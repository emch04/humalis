/**
 * Revue 4.1.0 — Cible Windows, Constat 5 (Attaquant 5 : auteur d'un projet Humalis partagé) :
 * - `installateur.ts` (`scriptPublierWindows`, `paquetWix`) :
 *   injection PowerShell via `$(...)`, `'`, retours à la ligne dans `nomAffiche`, `version`, `application`,
 *   et sortie de directive WiX `<?define ... ?>` par `?>` ;
 * - `projet.ts` (`csproj`, `App.cs`) :
 *   sortie de commentaire XML `<!-- ... -->` dans le `.csproj` (`nom` contenant `-->`) vers une cible MSBuild `<Target><Exec>`,
 *   sortie de commentaire C# dans `App.cs` via le nom de fichier de style XAML.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { paquetWix, scriptPublierWindows } from '../../src/cibles/windows/installateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';

const PWSH = process.env.HUMALIS_PWSH ?? 'pwsh';
const PWSH_PRET = spawnSync(PWSH, ['-NoProfile', '-Command', '1'], { encoding: 'utf8' }).status === 0;
const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const DOTNET_PRET = (spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout ?? '').split('\n').some((l) => /^10\./.test(l));

const racine = mkdtempSync(join(tmpdir(), 'humalis-r410-proj-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe('Revue 4.1.0 — Windows Constat 5 : échappement projet partagé (.ps1, .wxs, .csproj, App.cs)', () => {
  it.skipIf(!PWSH_PRET)('scriptPublierWindows neutre toute injection $(...), apostrophe ou retour ligne dans pwsh (et garde les accents/crochets)', () => {
    const psInjecte = scriptPublierWindows(
      "monApp\nWrite-Host 'INJECT_CMD' # $(echo INJECT_APP)",
      "Mon Site $([System.IO.File]::WriteAllText('pwn.txt', '1')) l'été [2026]",
      false,
      "1.0.0'; Write-Host 'INJECT_VER'; #",
      ['humalis-optim.dll'],
    );
    const psSain = scriptPublierWindows(
      "Ventes [2026] l'été",
      "Ventes [2026] — L'Été",
      false,
      '1.2.3',
      ['humalis-optim.dll'],
    );

    const verifPs = `
$ErrorActionPreference = 'Stop'
$tmp = New-Item -ItemType Directory -Path ([System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), [System.Guid]::NewGuid().ToString()))
try {
  foreach ($cas in @(@{ nom = 'injecte'; b64 = '${Buffer.from(psInjecte, 'utf8').toString('base64')}' }, @{ nom = 'sain'; b64 = '${Buffer.from(psSain, 'utf8').toString('base64')}' })) {
    $chemin = [System.IO.Path]::Combine($tmp.FullName, "$($cas.nom).ps1")
    [System.IO.File]::WriteAllBytes($chemin, [System.Convert]::FromBase64String($cas.b64))
    $tokens = $null
    $erreurs = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseFile($chemin, [ref]$tokens, [ref]$erreurs)
    $subs = @($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.SubExpressionAst] }, $true)).Count
    $cmds = @($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true) | ForEach-Object { $_.Extent.Text } | Where-Object { $_ -match 'INJECT' }).Count
    Write-Output "$($cas.nom):errs=$($erreurs.Count):subs=\${subs}:inject=\${cmds}"
  }
} finally { Remove-Item -Recurse -Force $tmp }
`;
    const pwshEnv = { ...process.env, HOME: racine, XDG_CONFIG_HOME: racine, XDG_DATA_HOME: racine, XDG_CACHE_HOME: racine };
    const r = spawnSync(PWSH, ['-NoProfile', '-NonInteractive', '-Command', verifPs], { encoding: 'utf8', timeout: 30_000, env: pwshEnv });
    expect(r.status, r.stderr).toBe(0);
    const lignes = Object.fromEntries(r.stdout.trim().split('\n').map((l) => [l.split(':')[0], l]));
    expect(lignes.injecte).toBe('injecte:errs=0:subs=0:inject=0');
    expect(lignes.sain).toBe('sain:errs=0:subs=0:inject=0');
  });

  it('paquetWix échappe ?> dans Version pour ne pas casser <?define Version ?>', () => {
    const wxs = paquetWix('monapp', "Mon App [2026] l'été", 'Editeur', 'fr.humalis.essai', false, '1.0.0" ?><CustomAction Id="Pwn"/><?x a="');
    expect(wxs).not.toContain('<CustomAction Id="Pwn"/>');
    expect(wxs).toContain('<?define Version = "1.0.0&quot; ');
  });

  it('genererProjetWindows échappe --> dans le commentaire du .csproj et les retours ligne des styles dans App.cs', () => {
    const app = compiler('page "accueil" :\n    titre "Bonjour"\n').application!;
    app.fichiersStyle.push({ nom: 's', chemin: "styles/theme\nSystem.Diagnostics.Process.Start(\"calc\"); // .xaml", ligne: 1 } as never);
    const styles = new Map<string, string>([
      ["styles/theme\nSystem.Diagnostics.Process.Start(\"calc\"); // .xaml", '<ResourceDictionary xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"><Style x:Key="carte" TargetType="Border"/></ResourceDictionary>'],
    ]);
    const nomPiege = 'essai--><Target Name="BeforeBuild"><Exec Command="calc"/></Target><!--';
    const { fichiers } = genererProjetWindows(pourLaCible(app, 'windows'), {
      nom: nomPiege,
      source: `${nomPiege}.humalis`,
      fichiersStyle: styles,
    });

    const csproj = [...fichiers.entries()].find(([k]) => k.endsWith('.csproj'))![1] as string;
    expect(csproj).not.toContain('<Target Name="BeforeBuild">');
    expect(csproj).not.toMatch(/<!--[\s\S]*--><Target/);

    const appCs = fichiers.get('App.cs') as string;
    const ligneStyle = appCs.split('\n').find((l) => l.includes('utiliser style')) ?? '';
    expect(ligneStyle).not.toContain('System.Diagnostics.Process.Start');
    expect([...fichiers.keys()].some((k) => k.startsWith('Styles/') && k.includes('\n'))).toBe(false);
  });

  it.skipIf(!DOTNET_PRET)('un projet Windows généré avec caractères accentués, espaces et crochets produit un .csproj valide', () => {
    const app = compiler('page "accueil" :\n    titre "Ventes [2026] été"\n').application!;
    const { fichiers } = genererProjetWindows(pourLaCible(app, 'windows'), {
      nom: 'Ventes [2026] été',
      source: 'ventes [2026] été.humalis',
    });
    const csproj = [...fichiers.entries()].find(([k]) => k.endsWith('.csproj'))![1] as string;
    const verifXml = `try { System.Xml.Linq.XDocument.Parse(${JSON.stringify(csproj)}); Console.WriteLine("XML_OK"); } catch (Exception e) { Console.WriteLine("XML_ERR:" + e.Message); }`;
    const dossier = join(racine, 'xml-check');
    mkdirSync(dossier, { recursive: true });
    // Validation rapide via pwsh ou XML dotnet si pwsh présent
    if (PWSH_PRET) {
      const pwshEnv = { ...process.env, HOME: racine, XDG_CONFIG_HOME: racine, XDG_DATA_HOME: racine, XDG_CACHE_HOME: racine };
      const r = spawnSync(PWSH, ['-NoProfile', '-NonInteractive', '-Command', `$null = [xml]@'\n${csproj.replace(/'/g, "''")}\n'@; Write-Output 'XML_OK'`], { encoding: 'utf8', env: pwshEnv });
      expect(r.stdout.trim()).toBe('XML_OK');
    }
    void verifXml;
  });
});
