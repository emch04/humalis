import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { serveurKotlin } from '../../src/cibles/android/bibliotheque.js';
import { SALONS_KT } from '../../src/cibles/android/salons.js';
import { SALONS_SWIFT } from '../../src/cibles/apple/salons.js';
import { COLLAGE_CS } from '../../src/cibles/windows/bibliotheque/collage.js';
import { SALONS_CS } from '../../src/cibles/windows/salons.js';
import { compiler } from '../../src/compilateur.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const SOURCE_MEDIAS = `source "coffre" :
    adresse "https://coffre.exemple.fr"
    session astratra
    donnee demande :
        texte : texte
    route "scan" :
        creer demande et rend une image

page "accueil" :
    variable scan = rien
    bouton "Charger"
    quand l'utilisateur clique sur "Charger" :
        envoyer requete vers "scan" de la source "coffre" avec texte = "secret" dans scan
    image scan avec description "Scan privé"
`;

function trouverContenant(fichiers: Map<string, string | Uint8Array>, motif: string): string {
  for (const v of fichiers.values()) {
    if (typeof v === 'string' && v.includes(motif)) return v;
  }
  throw new Error(`Fichier produit contenant « ${motif} » introuvable`);
}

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

describe('C15 — Purge des médias privés, fichiers collés et salons temps réel à la déconnexion (Android, Apple, Windows)', () => {
  it.skipIf('raison' in jvm)('Android (JVM) : MediasSources écrit dans cacheDir/humalis et se vide au départ de la personne, et SalonHumalis se ferme à la fin de session', () => {
    if ('raison' in jvm) return;
    const codeServeur = serveurKotlin(true).replaceAll('#{', '${');
    const idxMedias = codeServeur.indexOf('object MediasSources {');
    const finMedias = codeServeur.indexOf('\n}\n', idxMedias) + 3;
    const codeMedias = codeServeur.slice(idxMedias, finMedias);

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c15-kt-'));
    try {
      const essaiKt = `
import java.io.File

class ErreurHumalis(val raison: String) : RuntimeException(raison)
class Context(val cacheDir: File)
object Appli { lateinit var contexte: Context }
object Session {
    val quandPersonnePartie = mutableListOf<() -> Unit>()
    val quandSessionFermee = mutableListOf<() -> Unit>()
    fun partir() {
        for (nom in listOf("humalis", "humalis-recus")) File(Appli.contexte.cacheDir, nom).deleteRecursively()
        quandSessionFermee.forEach { it() }
        quandPersonnePartie.forEach { it() }
    }
}

${codeMedias}

fun main() {
    val cache = File("cache-appli").apply { mkdirs() }
    Appli.contexte = Context(cache)
    val octets = byteArrayOf(${[...PNG_1X1].map((b) => (b > 127 ? `${b - 256}` : `${b}`)).join(', ')})
    val uri = MediasSources.enregistrer(octets, "image/png", "image")
    val fichier = File(uri.removePrefix("file://"))
    val dansCacheHumalis = fichier.canonicalPath.startsWith(File(cache, "humalis").canonicalPath + File.separator)
    Session.partir()
    val existeApresDepart = fichier.exists()
    val champ = MediasSources::class.java.getDeclaredField("donneesParAdresse").apply { isAccessible = true }
    val enMemoire = (champ.get(MediasSources) as Map<*, *>).size
    println("KT|" + listOf(dansCacheHumalis, existeApresDepart, enMemoire).joinToString("|"))
}
`;
      writeFileSync(join(dir, 'Essai.kt'), essaiKt);
      const sortie = executerKotlinJvm(jvm, dir, ['Essai.kt'], 'EssaiKt').trim();
      expect(sortie).toBe('KT|true|false|0');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(SALONS_KT).toContain('Session.quandSessionFermee');
  });

  it('Apple (exécution Swift) : LecteurMediaSource vide ses octets en mémoire au départ de la personne, et SalonHumalis encode « / » / refuse « .. » et se ferme à la déconnexion', () => {
    const { application, diagnostics } = compiler(SOURCE_MEDIAS, 'medias.humalis');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(pourLaCible(application!, 'apple'), {
      nom: 'medias',
      source: 'medias.humalis',
    } as never);

    const serveurSwift = trouverContenant(fichiers, 'enum LecteurMediaSource {');
    const idxLecteur = serveurSwift.indexOf('@MainActor enum LecteurMediaSource {');
    const finLecteur = serveurSwift.indexOf('@MainActor final class Serveur {', idxLecteur);
    const codeLecteur = serveurSwift.slice(idxLecteur, finLecteur);

    const idxAdresseSalon = SALONS_SWIFT.indexOf('    private func adresse(_ nom: String) -> URL? {');
    const finAdresseSalon = SALONS_SWIFT.indexOf('\n    }\n', idxAdresseSalon) + 6;
    const codeAdresseSalon = SALONS_SWIFT.slice(idxAdresseSalon, finAdresseSalon).replace('private func adresse', 'func adresseSalon');

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c15-swift-'));
    try {
      const passage = join(dir, 'passage');
      mkdirSync(passage, { recursive: true });
      const mainSwift = `
import Foundation

enum ErreurHumalis: Error { case refus(String) }
enum DossierDePassage {
    static var url = URL(fileURLWithPath: ${JSON.stringify(passage)}, isDirectory: true)
    static var ouvert: URL {
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }
}
@MainActor final class Session {
    static let commun = Session()
    var quandPersonnePartie: [@MainActor () -> Void] = []
    var quandSessionFermee: [@MainActor () -> Void] = []
    func partir() {
        try? FileManager.default.removeItem(at: DossierDePassage.url)
        for f in quandSessionFermee { f() }
        for p in quandPersonnePartie { p() }
    }
}
enum Serveur { static let base = "https://jeu.exemple.fr" }

${codeLecteur}
${codeAdresseSalon}

@MainActor func tester() throws {
    let png = Data([${[...PNG_1X1].join(', ')}])
    let cle = try LecteurMediaSource.enregistrer(png, typeContenu: "image/png", rend: "image")
    Session.commun.partir()
    let miroir = Mirror(reflecting: LecteurMediaSource.self)
    _ = miroir
    // Après départ, enregistrer 32 autres médias ou vérifier que l'entrée a été purgée :
    let encore = (URL(string: cle).map { FileManager.default.fileExists(atPath: $0.path) }) ?? true
    let purge = !LecteurMediaSource.contientEnMemoirePourEssai(cle)
    let traversee = adresseSalon("../../autre")?.path ?? "refuse"
    let slash = adresseSalon("salle/secrete")?.absoluteString ?? "refuse"
    print("SWIFT|\\(encore)|\\(purge)|\\(traversee)|\\(slash.contains("salle%2Fsecrete") || slash == "refuse")")
}

// Aide si contientEnMemoirePourEssai n'existe pas encore avant correction :
extension LecteurMediaSource {
    ${codeLecteur.includes('static func toutLiberer(') ? 'static func contientEnMemoirePourEssai(_ cle: String) -> Bool { nombreEnMemoire > 0 }' : 'static func contientEnMemoirePourEssai(_ cle: String) -> Bool { true }'}
}

try MainActor.assumeIsolated { try tester() }
`;
      const srcPath = join(dir, 'main.swift');
      const binPath = join(dir, 'essai');
      writeFileSync(srcPath, mainSwift);
      execFileSync('swiftc', [srcPath, '-o', binPath]);
      const sortie = execFileSync(binPath, [], { encoding: 'utf8' }).trim();
      expect(sortie).toBe('SWIFT|false|true|refuse|true');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(SALONS_SWIFT).toContain('Session.commun.quandSessionFermee');
  });

  it.skipIf(!dotnet)('Windows (.NET) : MediasSources vide sa mémoire à la déconnexion, CollageHumalis utilise le dossier de passage purgé et refuse les fichiers internes, et SalonHumalis se ferme', () => {
    const { application, diagnostics } = compiler(SOURCE_MEDIAS, 'medias.humalis');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), {
      nom: 'medias',
      source: 'medias.humalis',
      identifiant: 'MediasEssai',
    } as never);

    const serveurCs = trouverContenant(fichiers, 'public static partial class MediasSources');
    const idxMedias = serveurCs.indexOf('public static partial class MediasSources');
    const finMedias = serveurCs.indexOf('\n}\n', idxMedias) + 3;
    const codeMediasCs = serveurCs.slice(idxMedias, finMedias);

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c15-cs-'));
    try {
      writeFileSync(
        join(dir, 'Essai.csproj'),
        '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings></PropertyGroup></Project>',
      );
      writeFileSync(
        join(dir, 'Programme.cs'),
        `using System;
using System.Collections.Concurrent;
using System.IO;
using System.Reflection;

namespace Humalis;

public sealed class ErreurHumalis(string m) : Exception(m);
public static class Configuration { public const string Identifiant = "MediasEssaiC15"; }
public static class Session
{
    public static event Action? PersonnePartie;
    public static event Action? SessionFermee;
    public static void Partir()
    {
        var passage = Path.Combine(Path.GetTempPath(), "humalis-" + Configuration.Identifiant);
        if (Directory.Exists(passage))
            foreach (var f in Directory.GetFiles(passage, "*", SearchOption.AllDirectories))
                try { File.Delete(f); } catch { }
        SessionFermee?.Invoke();
        PersonnePartie?.Invoke();
    }
}

${codeMediasCs}

public static class Programme
{
    public static void Main()
    {
        var png = Convert.FromBase64String("${PNG_1X1.toString('base64')}");
        var uri = MediasSources.Enregistrer(png, "image/png", "image");
        Session.Partir();
        var champ = typeof(MediasSources).GetField("donneesParAdresse", BindingFlags.NonPublic | BindingFlags.Static)!;
        var dict = (System.Collections.ICollection)champ.GetValue(null)!;
        var existe = File.Exists(new Uri(uri).LocalPath);
        Console.WriteLine($"CS|{existe}|{dict.Count}");
    }
}
`,
      );
      const r = spawnSync(dotnet!, ['run', '--project', join(dir, 'Essai.csproj'), '-p:UseSharedCompilation=false'], {
        encoding: 'utf8',
        env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
      });
      if (r.status !== 0) throw new Error(`dotnet run : ${r.stdout}${r.stderr}`);
      expect(r.stdout.trim()).toBe('CS|False|0');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    // CollageHumalis ne doit plus écrire dans "humalis-colle" hors du dossier de passage purgé, et doit filtrer les chemins internes.
    expect(COLLAGE_CS).not.toContain('"humalis-colle"');
    expect(COLLAGE_CS).toContain('"humalis-" + Configuration.Identifiant');
    expect(COLLAGE_CS).toContain('ResolveLinkTarget');
    expect(SALONS_CS).toContain('Session.SessionFermee');
  });
});
