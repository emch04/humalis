import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { DIRECT_KT } from '../../src/cibles/android/temps-reel.js';
import { DIRECT_CS } from '../../src/cibles/windows/bibliotheque/temps-reel.js';
import { compiler } from '../../src/compilateur.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

const execFileAsync = promisify(execFile);

function trouverDotnet(): string | null {
  for (const d of [process.env.HUMALIS_DOTNET, 'dotnet', join(homedir(), '.dotnet', 'dotnet')]) {
    if (!d) continue;
    try {
      if (spawnSync(d, ['--version'], { stdio: 'ignore' }).status === 0) return d;
    } catch {
      // suivant
    }
  }
  return null;
}

const jvm = outilsJvm();
const dotnet = trouverDotnet();

describe('C16 — Plafonnement mémoire par ligne des flux SSE « en direct » sur Android, Windows et Apple', () => {
  it.skipIf('raison' in jvm)('Android (JVM) : coupe immédiatement une ligne SSE sans \\n dépassant 64 Ko tout en acceptant un long flux de battements valides', () => {
    if ('raison' in jvm) return;
    const codeDirect = DIRECT_KT.replace(/^package .+$/m, '');
    const aLecteurBorne = codeDirect.includes('internal fun lireLigneDirectBornee(');
    const extrait = aLecteurBorne
      ? codeDirect.slice(codeDirect.indexOf('internal fun lireLigneDirectBornee('), codeDirect.indexOf('suspend fun ecouterDirect('))
      : `internal fun lireLigneDirectBornee(entree: java.io.BufferedInputStream, maxOctets: Int = 65_536): String? =
    java.io.BufferedReader(java.io.InputStreamReader(entree, Charsets.UTF_8)).readLine()`;

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c16-kt-'));
    try {
      const essaiKt = `
import java.io.BufferedInputStream
import java.io.ByteArrayInputStream
import java.io.IOException

${extrait}

fun main() {
    // 1. 2 500 lignes courtes (> 64 Ko cumulés, mais chaque ligne < 40 octets) doivent toutes passer.
    val sain = buildString {
        repeat(2500) { append(": battement-normal-du-serveur\\n") }
        append("data: change\\n")
    }.toByteArray(Charsets.UTF_8)
    val entreeSaine = BufferedInputStream(ByteArrayInputStream(sain))
    var changements = 0
    while (true) {
        val l = lireLigneDirectBornee(entreeSaine) ?: break
        if (l == "data: change") changements++
    }

    // 2. Une seule ligne de 300 Ko sans \\n doit être coupée par IOException avant de tout tamponner.
    val piege = ByteArray(300_000) { 'A'.code.toByte() }
    val entreePiege = BufferedInputStream(ByteArrayInputStream(piege))
    val coupe = try {
        lireLigneDirectBornee(entreePiege)
        false
    } catch (_: IOException) {
        true
    }
    println("KT|" + changements + "|" + coupe)
}
`;
      writeFileSync(join(dir, 'Essai.kt'), essaiKt);
      const sortie = executerKotlinJvm(jvm, dir, ['Essai.kt'], 'EssaiKt').trim();
      expect(sortie).toBe('KT|1|true');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(DIRECT_KT).toContain('lireLigneDirectBornee(');
  });

  it.skipIf(!dotnet)('Windows (.NET) : Direct coupe une ligne SSE sans \\n dépassant 64 Ko tout en acceptant un flux prolongé de battements valides', async () => {
    let octetsEnvoyesPiege = 0;
    const serveur = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      if (req.url === '/sain/direct') {
        for (let i = 0; i < 2500; i++) res.write(': battement-normal-du-serveur\n');
        res.write('data: change\n\n');
        setTimeout(() => res.end(), 150);
        return;
      }
      // Flux piégé : envoie 512 Ko sans aucun '\n'
      const bloc = Buffer.alloc(16 * 1024, 0x41);
      for (let i = 0; i < 32; i++) {
        octetsEnvoyesPiege += bloc.length;
        res.write(bloc);
      }
      res.end('\ndata: change\n\n');
    });
    await new Promise<void>((r) => serveur.listen(0, '127.0.0.1', () => r()));
    const port = (serveur.address() as { port: number }).port;

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c16-cs-'));
    try {
      writeFileSync(
        join(dir, 'Essai.csproj'),
        '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings></PropertyGroup></Project>',
      );
      writeFileSync(join(dir, 'Direct.cs'), DIRECT_CS);
      writeFileSync(
        join(dir, 'Programme.cs'),
        `using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

public interface ISuspendre { void Suspendre(); void Reprendre(); }
public static class Serveur { public static string Base = "http://127.0.0.1:${port}"; }
public static class Session { public static string? Jeton => null; public static Task Renouveler() => Task.CompletedTask; }

public static class Programme
{
    public static async Task Main()
    {
        var relusSain = 0;
        using (var d1 = new Direct("/sain", () => { Interlocked.Increment(ref relusSain); return Task.CompletedTask; }))
        {
            await Task.Delay(1150);
        }
        var relusPiege = 0;
        using (var d2 = new Direct("/piege", () => { Interlocked.Increment(ref relusPiege); return Task.CompletedTask; }))
        {
            await Task.Delay(1150);
        }
        Console.WriteLine($"CS|{relusSain >= 1}|{relusPiege}");
    }
}
`,
      );
      writeFileSync(join(dir, 'vide.txt'), `${octetsEnvoyesPiege}`);
      const { stdout } = await execFileAsync(
        dotnet!,
        ['run', '--project', join(dir, 'Essai.csproj'), '-p:UseSharedCompilation=false'],
        { env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' } },
      );
      // Sur le flux piégé (512 Ko sans \n suivi de \ndata: change), Direct doit couper la connexion avant la fin de la ligne géante -> 0 changement déclenché.
      expect(stdout.trim()).toBe('CS|True|0');
    } finally {
      await new Promise<void>((r) => serveur.close(() => r()));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('Apple (exécution Swift) : fluxDirect coupe une ligne SSE sans \\n dépassant 64 Ko tout en acceptant un flux prolongé de battements valides', async () => {
    const { application, diagnostics } = compiler(
      `serveur "api" :
    donnee note :
        texte : texte

page "accueil" :
    si utilisateur est connecte :
        titre "Notes"
`,
      'notes.humalis',
    );
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(pourLaCible(application!, 'apple'), {
      nom: 'notes',
      source: 'notes.humalis',
    } as never);
    let serveurSwift = '';
    for (const v of fichiers.values()) {
      if (typeof v === 'string' && v.includes('func fluxDirect(')) {
        serveurSwift = v;
        break;
      }
    }
    expect(serveurSwift).not.toBe('');

    const serveur = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      if (req.url === '/sain/direct') {
        for (let i = 0; i < 2500; i++) res.write(': battement-normal-du-serveur\n');
        res.write('data: change\n\n');
        res.end();
        return;
      }
      res.write(Buffer.alloc(300_000, 0x41));
      res.end('\ndata: change\n\n');
    });
    await new Promise<void>((r) => serveur.listen(0, '127.0.0.1', () => r()));
    const port = (serveur.address() as { port: number }).port;

    const aParLigne = serveurSwift.includes('struct LignesDirectBorneesHumalis:');
    const codeSeq = aParLigne
      ? serveurSwift.slice(
          serveurSwift.indexOf('struct LignesDirectBorneesHumalis:'),
          serveurSwift.indexOf('// FIN_LIGNES_DIRECT_BORNEES'),
        )
      : '';

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c16-swift-'));
    try {
      const mainSwift = `
import Foundation

enum ErreurHumalis: Error { case refus(String) }
${codeSeq}

@main
struct EssaiC16 {
    static func lire(_ chemin: String) async -> (changements: Int, coupe: Bool) {
        let url = URL(string: "http://127.0.0.1:${port}" + chemin)!
        var changements = 0
        do {
            let (flux, _) = try await URLSession.shared.bytes(from: url)
            ${aParLigne ? 'for try await ligne in LignesDirectBorneesHumalis(flux: flux) where ligne == "data: change" { changements += 1 }' : 'for try await ligne in flux.lines where ligne == "data: change" { changements += 1 }'}
            return (changements, false)
        } catch {
            return (changements, true)
        }
    }

    static func main() async {
        let sain = await lire("/sain/direct")
        let piege = await lire("/piege/direct")
        print("SWIFT|\\(sain.changements)|\\(sain.coupe)|\\(piege.changements)|\\(piege.coupe)")
    }
}
`;
      const srcPath = join(dir, 'main.swift');
      const binPath = join(dir, 'essai');
      writeFileSync(srcPath, mainSwift);
      execFileSync('swiftc', ['-parse-as-library', srcPath, '-o', binPath]);
      const { stdout } = await execFileAsync(binPath, []);
      expect(stdout.trim()).toBe('SWIFT|1|false|0|true');
    } finally {
      await new Promise<void>((r) => serveur.close(() => r()));
      rmSync(dir, { recursive: true, force: true });
    }
    expect(serveurSwift).toContain('LignesDirectBorneesHumalis(flux: flux)');
  });
});
