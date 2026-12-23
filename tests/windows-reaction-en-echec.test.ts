import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REACTIF_CS } from '../src/cibles/windows/bibliotheque/reactif.js';

// Sur Windows, une réaction qui échoue ne fige pas les autres : ce qui attendait derrière elle repart, et repartira encore.
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

const PROGRAMME = `using Humalis; using System;
var s = new Signal(0d); double premier = -1, dernier = -1; var echoue = false;
new Effet(() => premier = (double)s.Lire()!);
new Effet(() => { var v = (double)s.Lire()!; if (echoue) throw new InvalidOperationException("raté " + v); });
new Effet(() => dernier = (double)s.Lire()!);
echoue = true;
try { s.Ecrire(1d); Console.WriteLine("§rien n'est dit"); } catch (InvalidOperationException e) { Console.WriteLine($"§{e.Message}"); }
Console.WriteLine($"§pendant : {premier} {dernier}");
echoue = false; s.Ecrire(2d);
Console.WriteLine($"§après : {premier} {dernier}");
var repris = -1d; echoue = true; new Effet(() => repris = (double)s.Lire()!);
try { s.Ecrire(3d); } catch (InvalidOperationException) { }
Console.WriteLine($"§encore : {premier} {dernier} {repris}");
var dites = 0; Effet.Signaler = _ => dites++; var auBout = false;
s.Ecrire(4d); auBout = true;
Console.WriteLine($"§signalée : {dites}, action au bout : {auBout}, {dernier}");
`;

describe('une réaction qui échoue, sur Windows', () => {
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('les autres suivent le changement, et l’erreur est rendue (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-reaction-echec-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Reactif.cs'), REACTIF_CS);
      writeFileSync(join(d, 'Programme.cs'), PROGRAMME);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, (r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 8).join('\n')).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual([
        'raté 1', 'pendant : 1 1', 'après : 2 2', 'encore : 3 3 3', 'signalée : 1, action au bout : True, 4',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
