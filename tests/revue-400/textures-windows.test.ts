/**
 * Revue 4.0.0 — le transcodeur KTX2 natif vu depuis C# (TexturesKtx2.cs, cible Windows) : la structure
 * HTTextureDecodee que C# déclare pour P/Invoke doit avoir exactement la disposition de celle du C.
 *
 * Windows n'est pas sur cette machine, mais .NET et P/Invoke, si : l'essai compile textures_humalis.cpp en
 * bibliothèque partagée (libtextures_humalis.dylib), compile un petit programme .NET qui contient le
 * TexturesKtx2.cs EXACT que produit le compilateur, et transcode par lui une texture RGBA8 connue. Les deux
 * dispositions (C et C#) sont les mêmes sous Windows x64 et ARM64 : int de 4 octets, pointeur de 8, alignement naturel.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler as compilerHumalis } from '../../src/compilateur.js';
import { TEXTURES_CPP, TEXTURES_H } from '../../src/cibles/commun/textures-natif.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { creerKtx2Rgba8 } from '../../src/medias/ktx2.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { clang, dossierConstruction, ecrire } from './aide-natif.js';

function trouverDotnet(): string | null {
  for (const d of ['dotnet', join(homedir(), '.dotnet', 'dotnet'), '/usr/local/share/dotnet/dotnet']) {
    try {
      execFileSync(d, ['--version'], { stdio: 'ignore', env: environnement() });
      return d;
    } catch {
      // suivant
    }
  }
  return null;
}

function environnement(): NodeJS.ProcessEnv {
  const maison = join(dossierConstruction(), 'dotnet-maison');
  return {
    ...process.env,
    DOTNET_CLI_HOME: maison,
    NUGET_PACKAGES: join(maison, 'paquets'),
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
    DOTNET_NOLOGO: '1',
    MSBUILDDISABLENODEREUSE: '1',
  };
}

const dotnet = clang() ? trouverDotnet() : null;

/** Le TexturesKtx2.cs que le compilateur met dans un projet Windows dont la scène a une texture .ktx2. */
function texturesKtx2Cs(): { texturesCs: string; transcodeurCs: string } {
  const texture = creerKtx2Rgba8(4, 4, new Uint8Array(64).fill(180));
  const medias = new Map([['sol.ktx2', { genre: 'image' as const, largeur: 4, hauteur: 4, octets: texture.byteLength, contenu: Buffer.from(texture).toString('base64') }]]);
  const source = `page "accueil" :
    materiau "sol" avec texture "sol.ktx2"
    titre "Terrain"
    scene 3d "plateau" de 400 par 300 avec description "Le terrain" :
        cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "sol"
`;
  const resultat = compilerHumalis(source);
  const { fichiers } = genererProjetWindows(pourLaCible(resultat.application!, 'windows'), { nom: 'Essai', source: 'essai.humalis', medias });
  const texturesCs = fichiers.get('Humalis/TexturesKtx2.cs')!;
  // La classe qui reçoit le transcodeur, recopiée telle quelle du code produit.
  const tout = [...fichiers.values()].find((c) => c.includes('public static class TranscodeurKtx2Humalis'))!;
  const bloc = tout.slice(tout.indexOf('public static class TranscodeurKtx2Humalis'));
  const transcodeurCs = `using System;\nnamespace Humalis;\n${bloc.slice(0, bloc.indexOf('\n}\n') + 3)}`;
  return { texturesCs, transcodeurCs };
}

const PROGRAMME = `using System;
using System.IO;
using Humalis;

internal static class Programme
{
    private static int Main(string[] args)
    {
        InitTexturesKtx2Humalis.Installer();
        var r = TranscodeurKtx2Humalis.Transcoder!(File.ReadAllBytes(args[0]), int.Parse(args[1]));
        if (r is null) { Console.WriteLine("refusee"); return 0; }
        var t = r.Value;
        Console.WriteLine($"transcodee {t.Largeur}x{t.Hauteur} format {t.Format} taille {t.Donnees.Length} niveaux {t.Niveaux.Length}");
        foreach (var n in t.Niveaux) Console.WriteLine($"niveau {n.W}x{n.H} decalage {n.Off} taille {n.Len}");
        Console.WriteLine("octets " + Convert.ToHexString(t.Donnees, 0, Math.Min(16, t.Donnees.Length)));
        return 0;
    }
}
`;

describe.skipIf(!dotnet)('revue 4.0.0 — textures KTX2 : la structure partagée entre C et C# (P/Invoke)', { timeout: 120_000 }, () => {
  let sortie = '';
  let dossier = '';

  beforeAll(() => {
    dossier = join(dossierConstruction(), 'csharp');
    sortie = join(dossier, 'sortie');
    mkdirSync(sortie, { recursive: true });
    const { texturesCs, transcodeurCs } = texturesKtx2Cs();
    ecrire(join(dossier, 'Humalis', 'TexturesKtx2.cs'), texturesCs);
    ecrire(join(dossier, 'Humalis', 'Transcodeur.cs'), transcodeurCs);
    ecrire(join(dossier, 'Programme.cs'), PROGRAMME);
    const majeure = execFileSync(dotnet!, ['--version'], { encoding: 'utf8', env: environnement() }).trim().split('.')[0];
    ecrire(join(dossier, 'Essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net${majeure}.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <UseAppHost>false</UseAppHost>
  </PropertyGroup>
</Project>
`);
    // La couche C, telle que le projet Windows la compile en textures_humalis.dll (ici en .dylib, sans Basis
    // Universal : la voie RGBA8 suffit à remplir la structure).
    ecrire(join(dossier, 'natif', 'textures_humalis.h'), TEXTURES_H);
    ecrire(join(dossier, 'natif', 'textures_humalis.cpp'), TEXTURES_CPP);
    execFileSync('clang++', ['-std=c++17', '-O1', '-shared', '-fPIC', '-I', join(dossier, 'natif'), join(dossier, 'natif', 'textures_humalis.cpp'), '-o', join(sortie, 'libtextures_humalis.dylib')]);
    const r = spawnSync(dotnet!, ['build', join(dossier, 'Essai.csproj'), '-c', 'Release', '-o', sortie, '-p:UseSharedCompilation=false', '-nologo', '-v', 'q'], { encoding: 'utf8', env: environnement() });
    if (r.status !== 0) throw new Error(`dotnet build : ${r.stdout}${r.stderr}`);
    if (!existsSync(join(sortie, 'libtextures_humalis.dylib'))) copyFileSync(join(dossier, 'natif', 'libtextures_humalis.dylib'), join(sortie, 'libtextures_humalis.dylib'));
  }, 10 * 60_000);

  function transcoder(octets: Uint8Array) {
    const chemin = join(dossier, `texture-${octets.length}.ktx2`);
    writeFileSync(chemin, octets);
    const r = spawnSync(dotnet!, [join(sortie, 'Essai.dll'), chemin, '0'], { encoding: 'utf8', cwd: sortie, env: environnement(), timeout: 60_000 });
    return { code: r.status, signal: r.signal, sortie: `${r.stdout}${r.stderr}`.split('\n').slice(0, 25).join('\n') };
  }

  it('une texture RGBA8 de 8 × 4 pixels revient intacte en C# : pixels, taille, niveau', () => {
    const pixels = Uint8Array.from({ length: 8 * 4 * 4 }, (_, i) => (i * 7) & 0xff);
    const r = transcoder(creerKtx2Rgba8(8, 4, pixels));
    const attendu = `transcodee 8x4 format 0 taille 128 niveaux 1
niveau 8x4 decalage 0 taille 128
octets ${Buffer.from(pixels.subarray(0, 16)).toString('hex').toUpperCase()}`;
    expect(r.sortie, `code ${r.code}, signal ${r.signal}\n${r.sortie}`).toContain(attendu);
    expect(r.code).toBe(0);
  });

  it('une texture de 300 × 200 pixels aussi (le pointeur des données ne se confond pas avec les dimensions)', () => {
    const pixels = Uint8Array.from({ length: 300 * 200 * 4 }, (_, i) => (i * 13) & 0xff);
    const r = transcoder(creerKtx2Rgba8(300, 200, pixels));
    expect(r.sortie, `code ${r.code}, signal ${r.signal}\n${r.sortie}`).toContain(`transcodee 300x200 format 0 taille 240000 niveaux 1\nniveau 300x200 decalage 0 taille 240000\noctets ${Buffer.from(pixels.subarray(0, 16)).toString('hex').toUpperCase()}`);
    expect(r.code).toBe(0);
  });

  it('un .ktx2 abîmé est refusé proprement, sans arrêter le programme', () => {
    const r = transcoder(new Uint8Array(200).fill(7));
    expect(r.sortie).toContain('refusee');
    expect(r.code).toBe(0);
  });
});
