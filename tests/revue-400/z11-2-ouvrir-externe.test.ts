/**
 * Revue 4.0.0, zone 11 (cible Windows), piste 2 : `UI.OuvrirExterne`.
 *
 * Une adresse venue d'une donnée (`lien "…" vers variable`, réponse d'un serveur) part dans
 * `Process.Start(… UseShellExecute = true)` : Windows la remet au programme inscrit pour son schéma (navigateur,
 * logiciel de courriel, téléphone). Avant la revue, seul le début (« https », « mailto »…) était regardé : la chaîne
 * entière partait telle quelle, guillemets, espaces et retours à la ligne compris, et `mailto:…?attach=` aussi.
 *
 * 1. Lecture : OuvrirExterne ne passe à Process.Start que l'adresse rendue par `AdresseExterneHumalis.Verifier`.
 * 2. Exécution : `AdresseExterne.cs`, tel que le produit le compilateur, tourne avec .NET sur cette machine (il ne
 *    dépend pas de WPF) contre des adresses piégées. Ce que Windows fait ensuite de l'adresse se voit dans la séance
 *    (LISEZMOI-SEANCE.txt, partie 2), avec le programme qui affiche un bouton par adresse.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { ADRESSE_EXTERNE_CS } from '../../src/cibles/windows/bibliotheque/adresses.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { ADRESSES_PIEGEES } from './z11-windows/adresses-piegees.js';
import { dossierConstruction, ecrire } from './aide-natif.js';

describe('revue 4.0.0, Z11-2 — OuvrirExterne ne passe à Windows qu\'une adresse vérifiée (lecture du code produit)', () => {
  const resultat = compiler('page "accueil" :\n    variable site = "https://exemple.fr"\n    lien "Le site" vers site\n');
  const { fichiers } = genererProjetWindows(pourLaCible(resultat.application!, 'windows'), { nom: 'Essai', source: 'essai.humalis' });
  const interfaceCs = fichiers.get('Humalis/Interface.cs')!;

  it('le projet contient AdresseExterne.cs, tel que le générateur l\'écrit', () => {
    expect(fichiers.get('Humalis/AdresseExterne.cs')?.replace('[System.Diagnostics.DebuggerNonUserCode]\n', '')).toBe(ADRESSE_EXTERNE_CS);
  });

  it('Process.Start ne reçoit que l\'adresse rendue par Verifier, et un refus est montré', () => {
    const debut = interfaceCs.indexOf('public static Task OuvrirExterne(string adresse)');
    const corps = interfaceCs.slice(debut, interfaceCs.indexOf('\n    }\n', debut));
    expect(corps).toContain('if (AdresseExterneHumalis.Verifier(propre, out var raison) is not { } sure)');
    expect(corps).toContain('Messages.Afficher(raison, "erreur");');
    expect(corps).toContain('Process.Start(new ProcessStartInfo(sure) { UseShellExecute = true })');
    expect(corps).not.toMatch(/ProcessStartInfo\((propre|adresse|lue)\)/);
    // Le seul UseShellExecute = true de toute la cible est celui-là.
    expect([...fichiers.values()].join('\n').match(/UseShellExecute = true/g)).toHaveLength(1);
  });
});

function trouverDotnet(): string | null {
  for (const d of [process.env.HUMALIS_DOTNET, 'dotnet', join(homedir(), '.dotnet', 'dotnet')]) {
    if (!d) continue;
    try {
      if (/^10\./m.test(execFileSync(d, ['--list-sdks'], { encoding: 'utf8' }))) return d;
    } catch {
      // suivant
    }
  }
  return null;
}

const dotnet = trouverDotnet();

const PROGRAMME = `using System;
using System.IO;
using System.Text.Json;
using Humalis;

var entrees = JsonSerializer.Deserialize<string[]>(File.ReadAllText(args[0]))!;
var sorties = new object[entrees.Length];
for (var i = 0; i < entrees.Length; i++)
{
    var sure = AdresseExterneHumalis.Verifier(entrees[i], out var raison);
    sorties[i] = new { entree = entrees[i], sure, raison };
}
File.WriteAllText(args[1], JsonSerializer.Serialize(sorties));
`;

interface Verdict { entree: string; sure: string | null; raison: string }

describe.skipIf(!dotnet)('revue 4.0.0, Z11-2 — AdresseExterne.cs face aux adresses piégées (exécution .NET)', { timeout: 10 * 60_000 }, () => {
  let verdicts: Map<string, Verdict> | undefined;

  function verifier(): Map<string, Verdict> {
    if (verdicts) return verdicts;
    const dossier = join(dossierConstruction(), 'z11-adresses');
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    ecrire(join(dossier, 'AdresseExterne.cs'), ADRESSE_EXTERNE_CS);
    ecrire(join(dossier, 'Programme.cs'), PROGRAMME);
    ecrire(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup></Project>');
    const entrees = [...ADRESSES_PIEGEES.map((a) => a.adresse)];
    writeFileSync(join(dossier, 'entrees.json'), JSON.stringify(entrees));
    const r = spawnSync(dotnet!, ['run', '--project', join(dossier, 'Essai.csproj'), '-p:UseSharedCompilation=false', '--', join(dossier, 'entrees.json'), join(dossier, 'sorties.json')], {
      encoding: 'utf8', env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
    });
    if (r.status !== 0) throw new Error(`dotnet run : ${r.stdout}${r.stderr}`);
    const liste = JSON.parse(readFileSync(join(dossier, 'sorties.json'), 'utf8')) as Verdict[];
    verdicts = new Map(liste.map((v) => [v.entree, v]));
    return verdicts;
  }

  for (const cas of ADRESSES_PIEGEES) {
    it(`${cas.titre} : ${cas.attendu === null ? 'refusée' : `ouverte comme ${cas.attendu}`}`, () => {
      const v = verifier().get(cas.adresse)!;
      if (cas.attendu === null) {
        expect(v.sure, JSON.stringify(v)).toBeNull();
        // Le refus est expliqué en français, sans répéter l'adresse.
        expect(v.raison).toMatch(/[a-zé] : il n'est pas ouvert\.$|hors de l'application\.$/);
      } else {
        expect(v.sure, JSON.stringify(v)).toBe(cas.attendu);
      }
    });
  }

  it('toute adresse acceptée garde un des quatre schémas, sans espace, guillemet ni caractère de contrôle', () => {
    for (const v of verifier().values()) {
      if (v.sure === null) continue;
      expect(v.sure).toMatch(/^(https?:\/\/|mailto:|tel:)/);
      expect(v.sure).not.toMatch(/[\s"\u0000-\u001f\u007f]/);
      expect(v.sure.toLowerCase()).not.toContain('attach');
    }
  });
});
