import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADRESSE_DATA_CS } from '../src/cibles/windows/bibliotheque/svg.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';

// Une image écrite dans son adresse (« data: ») : Windows en lit les octets, comme un navigateur.

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="4" fill="#ff0000"/> 100 % é</svg>';
const CAS: [string, string][] = [
  ['data:image/png;base64,iVBORw0KGgo=', 'image/png 89504E470D0A1A0A'],
  // Des retours à la ligne et un « = » oublié : un navigateur les accepte.
  ['data:image/png;base64,iVBO\nRw0K Ggo', 'image/png 89504E470D0A1A0A'],
  ['data:image/png;base64,iVBORw0KGgo%3D', 'image/png 89504E470D0A1A0A'],
  [`data:image/svg+xml,${encodeURIComponent(SVG)}`, `image/svg+xml ${Buffer.from(SVG).toString('hex').toUpperCase()}`],
  [`data:image/svg+xml;charset=utf-8,${SVG}`, `image/svg+xml ${Buffer.from(SVG).toString('hex').toUpperCase()}`],
  [`DATA:IMAGE/SVG+XML;BASE64,${Buffer.from(SVG).toString('base64')}`, `image/svg+xml ${Buffer.from(SVG).toString('hex').toUpperCase()}`],
  ['data:,abc', 'text/plain 616263'],
  ['data:image/png;base64', 'rien'],
  ['data:image/png;base64,***', 'rien'],
  ['https://exemple.fr/a.png', 'rien'],
];

describe.skipIf(!avecDotnet)('une image « data: » sur Windows', () => {
  it('donne sa sorte et ses octets', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-data-cs-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'AdresseData.cs'), ADRESSE_DATA_CS);
      writeFileSync(join(d, 'cas.json'), JSON.stringify(CAS.map(([a]) => a)));
      writeFileSync(join(d, 'Program.cs'), `foreach (var a in System.Text.Json.JsonSerializer.Deserialize<string[]>(System.IO.File.ReadAllText("cas.json"))!)
    System.Console.WriteLine(Humalis.AdresseData.Lire(a) is { } lu ? lu.Sorte + " " + System.Convert.ToHexString(lu.Octets) : "rien");`);
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: d, encoding: 'utf8', timeout: 180_000 });
      expect(r.stdout.trim().split(/\r?\n/), r.stdout + r.stderr).toEqual(CAS.map(([, attendu]) => attendu));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 200_000);
});
