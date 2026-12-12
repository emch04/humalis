/**
 * Revue 4.1.0 — Cible Windows, Constat 2 (Attaquant 2 : chemins et tailles de fichiers) :
 * - `Tableaux.cs` (`TableauHumalis.LireCsv`, `LireJson`, `Ecrire`, `TableauxPage.Chemin`) :
 *   chemins UNC (`\\serveur\partage`), noms de périphérique Windows (`CON`, `NUL`, `COM1`),
 *   flux NTFS (`:flux`), points/espaces finaux, liens symboliques hors projet, taille démesurée ;
 * - `Optim.cs` (`OptimHighsHumalis.ResoudreFichierModeleAsync`) :
 *   noms de périphérique Windows, points/espaces finaux, lien symbolique sortant du projet avant appel HiGHS ;
 * - `Vision.cs` (`V.VisionEnregistrer`, `V.VisionObjets`, `V.VisionLargeur`) :
 *   périphériques Windows, flux NTFS, points/espaces finaux, lien symbolique sur modèle ONNX, fichier image/modèle géant.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, trouverLibHighsNative } from '../../src/cibles/commun/optim-natif.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { OPTIM_CS } from '../../src/cibles/windows/optim.js';
import { TABLEAUX_CS } from '../../src/cibles/windows/tableaux.js';
import { VISION_CS } from '../../src/cibles/windows/vision.js';
import { pourLaCible } from '../../src/ri/plateforme.js';

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const DOTNET_PRET = (spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout ?? '').split('\n').some((l) => /^10\./.test(l));
const HIGHS = trouverLibHighsNative();

const racine = mkdtempSync(join(tmpdir(), 'humalis-r410-chemins-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

function compilerProjetCSharp(dossier: string, sources: Record<string, string>, dylibs: string[] = []): void {
  mkdirSync(dossier, { recursive: true });
  for (const [nom, texte] of Object.entries(sources)) {
    mkdirSync(dirname(join(dossier, nom)), { recursive: true });
    writeFileSync(join(dossier, nom), texte);
  }
  const elementsDylib = dylibs.map((d) => `<None Include="${d}" CopyToOutputDirectory="PreserveNewest" />`).join('');
  writeFileSync(
    join(dossier, 'Essai.csproj'),
    `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks><EnableDefaultCompileItems>false</EnableDefaultCompileItems></PropertyGroup>
  <ItemGroup>${Object.keys(sources).map((s) => `<Compile Include="${s}" />`).join('')}${elementsDylib}</ItemGroup>
</Project>`,
  );
  const build = spawnSync(DOTNET, ['build', '--nologo', '-v:q'], {
    cwd: dossier,
    encoding: 'utf8',
    timeout: 180_000,
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
  });
  if (build.status !== 0) throw new Error(`dotnet build a échoué :\n${build.stdout}\n${build.stderr}`);
}

function executerBinaire(dossier: string, cwd: string, args: string[] = []): string {
  const dll = join(dossier, 'bin', 'Debug', 'net10.0', 'Essai.dll');
  const r = spawnSync(DOTNET, [dll, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
  });
  if (r.status !== 0) throw new Error(`Essai.dll (${r.status}) :\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

describe.skipIf(!DOTNET_PRET || !HIGHS)('Revue 4.1.0 — Windows Constat 2 : chemins et tailles de fichiers en C#', () => {
  it('Tableaux.cs refuse UNC, périphériques Windows, flux NTFS, points finaux, symlinks sortants et gros fichiers, mais accepte « ventes [2026] été.csv »', () => {
    const appDir = join(racine, 'tab-app');
    const travail = join(racine, 'tab-travail');
    const dehors = join(racine, 'tab-dehors');
    mkdirSync(travail, { recursive: true });
    mkdirSync(dehors, { recursive: true });

    writeFileSync(join(dehors, 'secret.csv'), 'nom;prix\nsecret;99\n');
    symlinkSync(join(dehors, 'secret.csv'), join(travail, 'lien.csv'));
    writeFileSync(join(travail, 'geant.csv'), '');
    truncateSync(join(travail, 'geant.csv'), 260 * 1024 * 1024);
    writeFileSync(join(travail, 'ventes [2026] été.csv'), 'nom;prix\nstylo;1,5\n');
    writeFileSync(join(dehors, 'choisi [été].csv'), 'nom;prix\ncahier;3,2\n');

    const projet = genererProjetWindows(
      pourLaCible(compiler('programme :\n    afficher "ok"\n').application!, 'windows'),
      { nom: 'essai', source: 'essai.humalis' },
    ).fichiers;

    const programCs = `using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Humalis;

static TableauHumalis Lire(string chemin)
{
    var plan = JsonDocument.Parse("""{"op":"lire","colonnes":[["nom","texte","nom"],["prix","nombre","prix"]]}""").RootElement;
    return new TableauHumalis(plan, new List<object?> { chemin }, null, null);
}

static string Tester(Action a)
{
    try { a(); return "OK"; }
    catch (Exception e) { return "REFUS:" + e.GetType().Name + ":" + e.Message.Replace("\\n", " "); }
}

var cas = new (string Nom, Func<string> Run)[]
{
    ("lire_unc", () => Tester(() => Lire("\\\\\\\\serveur\\\\partage\\\\a.csv").EnListe())),
    ("lire_dev_con", () => Tester(() => { File.WriteAllText("CON.csv", "nom;prix\\na;1\\n"); Lire("CON.csv").EnListe(); })),
    ("lire_flux", () => Tester(() => Lire("a.csv:flux").EnListe())),
    ("lire_point_fin", () => Tester(() => Lire("sous/a.csv.").EnListe())),
    ("lire_symlink_sortant", () => Tester(() => Lire("lien.csv").EnListe())),
    ("lire_geant", () => Tester(() => Lire("geant.csv").EnListe())),
    ("lire_parent_relatif", () => Tester(() => Lire("../tab-dehors/secret.csv").EnListe())),
    ("ecrire_unc", () => Tester(() => Lire("ventes [2026] été.csv").Ecrire("\\\\\\\\serveur\\\\partage\\\\x.csv"))),
    ("ecrire_con", () => Tester(() => Lire("ventes [2026] été.csv").Ecrire("CON.csv"))),
    ("ecrire_flux", () => Tester(() => Lire("ventes [2026] été.csv").Ecrire("out.csv:flux"))),
    ("ecrire_symlink", () => Tester(() => Lire("ventes [2026] été.csv").Ecrire("lien.csv"))),
    ("ecrire_parent", () => Tester(() => Lire("ventes [2026] été.csv").Ecrire("../tab-dehors/pwn.csv"))),
    ("sain_relatif", () =>
    {
        var t = Lire("ventes [2026] été.csv");
        t.Ecrire("export [2026] été.csv");
        return t.Nombre() == 1 && File.Exists("export [2026] été.csv") ? "OK" : "KO";
    }),
    ("sain_fiche_absolue", () =>
    {
        var t = Lire(Path.GetFullPath("../tab-dehors/choisi [été].csv"));
        return t.Nombre() == 1 ? "OK" : "KO";
    }),
};

foreach (var c in cas) Console.WriteLine(c.Nom + "=" + c.Run());
`;

    compilerProjetCSharp(appDir, {
      'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
      'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
      'Tableaux.cs': TABLEAUX_CS,
      'Program.cs': programCs,
    });

    const lignes = executerBinaire(appDir, travail).trim().split('\n');
    const res = Object.fromEntries(lignes.map((l) => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx), l.slice(idx + 1)];
    }));

    expect(res.lire_unc).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:UNC|interdit)/i);
    expect(res.lire_dev_con).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:périphérique|interdit)/i);
    expect(res.lire_flux).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:flux|deux-points|interdit)/i);
    expect(res.lire_point_fin).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:point|espace|interdit)/i);
    expect(res.lire_symlink_sortant).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:lien|sortir|interdit)/i);
    expect(res.lire_geant).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:volumineux|taille|interdit)/i);
    expect(res.lire_parent_relatif).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:sortir|interdit|\.\.)/i);
    expect(res.ecrire_unc).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:UNC|interdit)/i);
    expect(res.ecrire_con).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:périphérique|interdit)/i);
    expect(res.ecrire_flux).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:flux|deux-points|interdit)/i);
    expect(res.ecrire_symlink).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:lien|sortir|interdit)/i);
    expect(res.ecrire_parent).toMatch(/^REFUS:(?:ErreurHumalis|InvalidOperationException):.*(?:sortir|interdit|\.\.)/i);
    expect(res.sain_relatif).toBe('OK');
    expect(res.sain_fiche_absolue).toBe('OK');
  }, 180_000);

  it('Optim.cs refuse CON.lp, point final, chemin //serveur et symlink sortant AVANT d’appeler HiGHS', () => {
    const appDir = join(racine, 'opt-app');
    const travail = join(racine, 'opt-travail');
    const dehors = join(racine, 'opt-dehors');
    mkdirSync(appDir, { recursive: true });
    mkdirSync(travail, { recursive: true });
    mkdirSync(dehors, { recursive: true });

    const lp = 'Maximize\n obj: x\nSubject To\n c1: x <= 7\nEnd\n';
    writeFileSync(join(dehors, 'secret.lp'), lp);
    symlinkSync(join(dehors, 'secret.lp'), join(travail, 'evasion.lp'));
    writeFileSync(join(travail, 'CON.lp'), lp);
    writeFileSync(join(travail, 'modele [2026] été.lp'), lp);

    writeFileSync(join(appDir, 'humalis-optim.h'), HUMALIS_OPTIM_H);
    writeFileSync(join(appDir, 'humalis-optim.c'), HUMALIS_OPTIM_C);
    execFileSync(
      'cc',
      ['-O2', '-std=c11', `-I${appDir}`, `-I${HIGHS!.dossierInclude}`, '-c', join(appDir, 'humalis-optim.c'), '-o', join(appDir, 'humalis-optim.o')],
      { stdio: 'pipe' },
    );
    execFileSync(
      'c++',
      ['-O2', '-dynamiclib', join(appDir, 'humalis-optim.o'), HIGHS!.bibliotheque, '-lc++', '-o', join(appDir, 'humalis-optim.dylib')],
      { stdio: 'pipe' },
    );

    const projet = genererProjetWindows(
      pourLaCible(compiler('programme :\n    variable p = optimiser :\n        choisir x (nombre entre 0 et 10)\n        maximiser x\n    afficher p.objectif\n').application!, 'windows'),
      { nom: 'essai', source: 'essai.humalis' },
    ).fichiers;

    const programCs = `using System;
using System.Threading.Tasks;
using Humalis;

static async Task<string> Tester(string chemin)
{
    try
    {
        var f = (Fiche)(await OptimHumalis.ResoudreFichierModeleAsync(chemin, 5, 1))!;
        return "OK:" + f["statut"] + ":" + f["objectif"];
    }
    catch (Exception e)
    {
        return "REFUS:" + e.Message.Replace("\\n", " ");
    }
}

foreach (var c in new[] { "CON.lp", "modele.lp.", "//serveur/x.lp", "evasion.lp", "modele [2026] été.lp" })
    Console.WriteLine(c + "=" + await Tester(c));
`;

    const sourcesOpt: Record<string, string> = {
      'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
      'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
      'Optim.cs': OPTIM_CS,
      'Program.cs': programCs,
    };
    for (const nom of ['Fonctions.cs', 'Taches.cs']) {
      const c = projet.get(`Humalis/${nom}`);
      if (typeof c === 'string') sourcesOpt[nom] = c;
    }
    compilerProjetCSharp(appDir, sourcesOpt, ['humalis-optim.dylib']);

    const lignes = executerBinaire(appDir, travail).trim().split('\n');
    const res = Object.fromEntries(lignes.map((l) => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx), l.slice(idx + 1)];
    }));

    expect(res['CON.lp']).toMatch(/^REFUS:.*périphérique|relatif|interdit/i);
    expect(res['modele.lp.']).toMatch(/^REFUS:.*point|espace|interdit/i);
    expect(res['//serveur/x.lp']).toMatch(/^REFUS:/);
    expect(res['evasion.lp']).toMatch(/^REFUS:.*lien|sortir|interdit/i);
    expect(res['modele [2026] été.lp']).toBe('OK:optimal:7');
  }, 180_000);

  it('Vision.cs refuse périphériques, flux NTFS, UNC, points finaux, symlinks et fichiers géants avant tout P/Invoke', () => {
    const appDir = join(racine, 'vis-app');
    const travail = join(racine, 'vis-travail');
    const dehors = join(racine, 'vis-dehors');
    mkdirSync(travail, { recursive: true });
    mkdirSync(dehors, { recursive: true });

    writeFileSync(join(dehors, 'secret.onnx'), 'ONNX_FAUX');
    symlinkSync(join(dehors, 'secret.onnx'), join(travail, 'evasion.onnx'));
    writeFileSync(join(travail, 'geante.png'), '');
    truncateSync(join(travail, 'geante.png'), 140 * 1024 * 1024);
    writeFileSync(join(travail, 'humalis.modeles.json'), JSON.stringify({
      'CON.onnx': { sha256: 'a'.repeat(64) },
      'evasion.onnx': { sha256: 'a'.repeat(64) },
      'mod.onnx:flux': { sha256: 'a'.repeat(64) },
      'mod.onnx.': { sha256: 'a'.repeat(64) },
    }));

    const projet = genererProjetWindows(
      pourLaCible(compiler('programme :\n    afficher "ok"\n').application!, 'windows'),
      { nom: 'essai', source: 'essai.humalis' },
    ).fichiers;

    const programCs = `using System;
using System.IO;
using Humalis;

static string Tester(Action a)
{
    try { a(); return "OK"; }
    catch (Exception e) { return "REFUS:" + e.GetType().Name + ":" + e.Message.Replace("\\n", " "); }
}

var fakeImg = new byte[] { 137, 80, 78, 71 };
Console.WriteLine("enreg_con=" + Tester(() => V.VisionEnregistrer(fakeImg, "CON.png")));
Console.WriteLine("enreg_flux=" + Tester(() => V.VisionEnregistrer(fakeImg, "a.png:flux.png")));
Console.WriteLine("enreg_point=" + Tester(() => V.VisionEnregistrer(fakeImg, "sous/a.png.")));
Console.WriteLine("enreg_espace=" + Tester(() => V.VisionEnregistrer(fakeImg, "sous /a.png")));
Console.WriteLine("objets_con=" + Tester(() => V.VisionObjets(fakeImg, "CON.onnx")));
Console.WriteLine("objets_symlink=" + Tester(() => V.VisionObjets(fakeImg, "evasion.onnx")));
Console.WriteLine("objets_flux=" + Tester(() => V.VisionObjets(fakeImg, "mod.onnx:flux")));
Console.WriteLine("objets_point=" + Tester(() => V.VisionObjets(fakeImg, "mod.onnx.")));
Console.WriteLine("extraire_geant=" + Tester(() => V.VisionLargeur(new Fiche { ["chemin"] = "geante.png" })));
Console.WriteLine("extraire_unc=" + Tester(() => V.VisionLargeur(new Fiche { ["chemin"] = "\\\\\\\\serveur\\\\partage\\\\x.png" })));
`;

    compilerProjetCSharp(appDir, {
      'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
      'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
      'Vision.cs': VISION_CS,
      'Program.cs': programCs,
    });

    const lignes = executerBinaire(appDir, travail).trim().split('\n');
    const res = Object.fromEntries(lignes.map((l) => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx), l.slice(idx + 1)];
    }));

    expect(res.enreg_con).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.enreg_flux).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.enreg_point).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.enreg_espace).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.objets_con).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.objets_symlink).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.objets_flux).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.objets_point).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.extraire_geant).toMatch(/^REFUS:InvalidOperationException:/);
    expect(res.extraire_unc).toMatch(/^REFUS:InvalidOperationException:/);
  }, 180_000);
});
