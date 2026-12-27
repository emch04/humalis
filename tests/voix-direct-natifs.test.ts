import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { VOIX_KT } from '../src/cibles/android/voix.js';
import { VOIX_SWIFT } from '../src/cibles/apple/voix.js';
import { ADRESSES_SWIFT, ADRESSES_AVEC_VALEURS_CS } from '../src/cibles/commun/adresses.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { VOIX_CS } from '../src/cibles/windows/voix.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { serveurDirect, sonPur } from './aide-serveur-direct.js';

// Parler en direct sur iPhone, iPad, Mac, Android et Windows : ce que chaque projet contient, puis la vraie conversation
// produite (C# et Swift) lancée contre un faux serveur, avec un faux son. Les attaques en font partie : un message
// démesuré, un son abîmé, une adresse étrangère, un jeton qui ne va jamais dans l'adresse.

const PROGRAMME = `source "api" :
    adresse "https://api.exemple.org/v1"
    session astratra
    route "assistant/direct" :
        parler en direct

page "accueil" :
    variable appel = rien
    variable messages = ["un", "deux"]
    titre "Assistant"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = "c1"
    bouton "Chut"
    quand l'utilisateur clique sur "Chut" :
        couper la parole
    bouton "Son"
    quand l'utilisateur clique sur "Son" :
        jouer le son "ding.mp3"
    si un son joue :
        bouton "Silence"
        quand l'utilisateur clique sur "Silence" :
            arreter le son
    si micro est coupe :
        texte "Micro coupé"
    colonne "fil" avec defilement interne depuis le bas :
        pour chaque m dans messages :
            texte "{m}"
    si "fil" est remonte :
        bouton "En bas"
        quand l'utilisateur clique sur "En bas" :
            aller en bas de "fil"
`;
const SANS = `page "accueil" :
    titre "Assistant"
    colonne "fil" avec defilement interne depuis le bas :
        texte "Bonjour"
    bouton "Son"
    quand l'utilisateur clique sur "Son" :
        jouer le son "ding.mp3"
`;
const PARTOUT = `source "api" :
    adresse "https://api.exemple.org/v1"
    session astratra
    route "assistant/direct" :
        parler en direct

variable appel = rien avec partagee

page "accueil" :
    titre "Assistant"
    champ "Message"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct partout avec "assistant/direct" de la source "api" dans appel
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        ecrire champ "Message" pendant l'appel
`;
type Generer = (a: never, o: never) => { fichiers: Map<string, unknown>; diagnostics: { gravite: string; message: string }[] };
const projet = (generer: unknown, source: string) => {
  const r = (generer as Generer)(compiler(source).application as never, { nom: 'Essai', source: 'essai.humalis' } as never);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichier = (fin: string) => { const n = [...r.fichiers.keys()].find((k) => k.endsWith(fin)); return n === undefined ? undefined : String(r.fichiers.get(n)); };
  return { fichier, tout: [...r.fichiers].filter(([n]) => /\.(swift|kt|cs|kts|xml|csproj|pbxproj|plist)$/.test(n)).map(([, c]) => String(c)).join('\n') };
};

describe('parler en direct : le code produit pour les applications', () => {
  it('Android : la conversation, la permission du micro, la fin avec la page, le fil et les sons suivis', () => {
    const p = projet(genererProjetAndroid, PROGRAMME);
    expect(p.fichier('/Voix.kt')).toContain('object ConversationHumalis');
    expect(p.fichier('/Sons.kt')).toContain('object SonsHumalis');
    expect(p.fichier('AndroidManifest.xml')).toContain('android.permission.RECORD_AUDIO');
    expect(p.fichier('AndroidManifest.xml')).toContain('android.permission.MODIFY_AUDIO_SETTINGS');
    expect(p.fichier('app/build.gradle.kts')).toContain('com.squareup.okhttp3:okhttp');
    expect(p.tout).toContain('ConversationHumalis.parler(Sources.api, "assistant/direct", listOf("conversation" to "c1")) { fiche -> appel = fiche }');
    expect(p.tout).toContain('DisposableEffect(Unit) { onDispose { ConversationHumalis.raccrocherAvecLaPage() } }');
    expect(p.tout).toMatch(/depuisLeBas = true, suiviPar = FilsHumalis\.fil\("[^"]+"\)/);
    expect(p.fichier('/Jeux.kt')).toContain('if (SONS_SUIVIS) return SonsHumalis.jouer(');
    const sans = projet(genererProjetAndroid, SANS);
    expect(sans.fichier('/Voix.kt')).toBeUndefined();
    expect(sans.fichier('/Sons.kt')).toBeUndefined();
    expect(sans.tout).not.toMatch(/RECORD_AUDIO|SonsHumalis|suiviPar = FilsHumalis/);
  });

  it('Windows : la conversation, le son du système, la fin avec la page, le fil et les sons suivis', () => {
    const p = projet(genererProjetWindows, PROGRAMME);
    expect(p.fichier('Humalis/Voix.cs')).toContain('class ConversationHumalis');
    expect(p.fichier('Humalis/VoixSon.cs')).toContain('AudioRenderCategory.Communications');
    expect(p.fichier('.csproj')).toContain('net10.0-windows10.0.19041.0');
    expect(p.tout).toContain('ConversationHumalis.Parler(Sources.Api, "assistant/direct", new (string, object?)[] { ("conversation", "c1") }, fiche => appel.Ecrire(fiche));');
    expect(p.tout).toContain('Arreter(ConversationHumalis.DeLaPage);');
    expect(p.tout).toMatch(/UI\.ZoneDefilante\(true, .*, FilsHumalis\.Fil\("[^"]+"\)\)/);
    expect(p.fichier('Humalis/Jeux.cs')).toContain('SonsHumalis.Suivre(joueur');
    const sans = projet(genererProjetWindows, SANS);
    expect(sans.fichier('Humalis/Voix.cs')).toBeUndefined();
    expect(sans.fichier('Humalis/Sons.cs')).toBeUndefined();
    expect(sans.tout).not.toContain('SonsHumalis');
  });

  it('Apple : la conversation, le texte du micro, la fin avec la page, le fil et les sons suivis', () => {
    const p = projet(genererProjetApple, PROGRAMME);
    expect(p.fichier('Humalis/Voix.swift')).toContain('final class ConversationHumalis');
    expect(p.fichier('Humalis/Sons.swift')).toContain('SonsHumalis');
    expect(p.tout).toContain('NSMicrophoneUsageDescription');
    expect(p.tout).toContain('ConversationHumalis.commune.raccrocherAvecLaPage()');
    expect(p.tout).toContain('suiviPar: FilsHumalis.communs.fil(');
    expect(p.tout).not.toContain('UIBackgroundModes');
    const sans = projet(genererProjetApple, SANS);
    expect(sans.fichier('Humalis/Voix.swift')).toBeUndefined();
    expect(sans.tout).not.toContain('NSMicrophoneUsageDescription');
  });
});

describe('parler en direct partout : ce que chaque application demande au système', () => {
  it('Android : un service au premier plan pour le micro, sa notification, et rien sans « partout »', () => {
    const p = projet(genererProjetAndroid, PARTOUT);
    expect(p.tout).toContain('emptyList(), partout = AppelPartoutHumalis) { fiche -> ');
    expect(p.tout).toMatch(/ConversationHumalis\.ecrire\(/);
    expect(p.fichier('/AppelPartout.kt')).toContain('FOREGROUND_SERVICE_TYPE_MICROPHONE');
    const m = p.fichier('AndroidManifest.xml')!;
    for (const x of ['FOREGROUND_SERVICE"', 'FOREGROUND_SERVICE_MICROPHONE"', 'POST_NOTIFICATIONS"', 'android:name=".AppelEnCoursHumalis"', 'android:foregroundServiceType="microphone"']) expect(m).toContain(x);
    const sans = projet(genererProjetAndroid, PROGRAMME);
    expect(sans.fichier('/AppelPartout.kt')).toBeUndefined();
    expect(sans.fichier('AndroidManifest.xml')).not.toMatch(/FOREGROUND_SERVICE|AppelEnCours/);
  });
  it.skipIf(manqueCompose())('Android : tout le Kotlin produit se compile', () => {
    const { application } = compiler(PARTOUT.replace('    bouton "Envoyer"\n', '    bouton "Preuve"\n    quand l\'utilisateur clique sur "Preuve" :\n        verifier identite :\n            afficher "Oui"\n    bouton "Envoyer"\n'));
    expect(compilerCompose(genererProjetAndroid(application!, { nom: 'Essai', source: 'essai.humalis' } as never).fichiers)).toEqual([]);
  }, 300_000);
  it('iPhone : le son en arrière-plan ; Windows : la page ne raccroche pas', () => {
    const p = projet(genererProjetApple, PARTOUT);
    expect(p.tout).toContain(', partout: true) { fiche in');
    expect(p.tout).toMatch(/UIBackgroundModes<\/key>\s*<array>\s*<string>audio<\/string>\s*<\/array>/);
    expect(p.tout).toContain('ConversationHumalis.commune.ecrire(');
    expect(p.tout).not.toContain('ActivitesHumalis.commencer("appel"');
    // L'activité en direct du nom de la variable : elle suit l'appel, et ne reste pas après une application arrêtée.
    const avec = projet(genererProjetApple, `activite en direct "appel" :\n    titre "Assistant"\n    texte "Appel en cours"\n\n${PARTOUT}`);
    expect(avec.tout).toContain('partout: true, activite: (debut: { Task { await ActivitesHumalis.commencer("appel", discret: true) } }, fin: { Task { await ActivitesHumalis.terminer("appel") } })) { fiche in');
    expect(avec.tout).toMatch(/\.task \{ await ActivitesHumalis\.terminer\("appel"\)/);
    // L'îlot dynamique d'un appel montre une onde, pas la première lettre du titre ; une autre activité garde sa lettre.
    expect(avec.tout).toContain('compactLeading: {\n                if ["appel"].contains(contexte.attributes.nom) { Image(systemName: "waveform") } else {');
    expect(projet(genererProjetApple, `activite en direct "livraison" :\n    titre "En route"\n\n${PARTOUT}`).tout).not.toContain('Image(systemName: "waveform")');
    const w = projet(genererProjetWindows, PARTOUT);
    expect(w.tout).toContain(', partout: true);');
    expect(w.tout).toContain('ConversationHumalis.Ecrire(V.T(');
  });
});

/** Le faux serveur : chaque conversation joue la scène nommée dans son adresse. */
const serveur = () => {
  let refusees = 0;
  return serveurDirect((c) => {
    const scene = new URL(c.url, 'http://x').searchParams.get('conversation');
    if (scene === 'jeton' && refusees++ === 0) return c.fermer(4401);
    c.envoyer({ type: 'ready' });
    if (scene === 'complete') {
      c.envoyer({ type: 'heard', text: 'Bonjour' });
      c.envoyer({ type: 'said', text: 'Bonsoir à vous' });
      c.envoyer({ type: 'audio', data: sonPur(1) });
    }
    if (scene === 'demesure') c.envoyer({ type: 'audio', data: 'A'.repeat(300 * 1024) });
    if (scene === 'abime') {
      c.envoyer({ type: 'audio', data: '%%%' });
      c.envoyer({ type: 'audio', data: 'AAAA' });
      c.envoyer('{"type":');
      c.envoyer({ type: 'said', text: 'Toujours là' });
    }
    if (scene === 'silence') { c.envoyer({ type: 'end', reason: 'IDLE' }); c.fermer(1000); }
    if (scene === 'quota') { c.envoyer({ type: 'error', reason: 'DAILY_LIMIT' }); c.fermer(4429); }
    if (scene === 'coupure') setTimeout(() => c.couper(), 50);
  });
};

const ATTENDU = [
  '§ refus : fini micro refuse',
  '§ complete : parle [Bonjour] [Bonsoir à vous] niveau 0.8',
  '§ chut : ecoute',
  '§ micro coupé : oui',
  '§ raccroche : fini raccroche, son rendu oui',
  '§ demesure : fini indisponible',
  '§ abime : ecoute [Toujours là] sons 0',
  '§ silence : fini silence',
  '§ quota : fini quota',
  '§ coupure : fini reseau',
  '§ jeton : ecoute, renouvelé 1',
  '§ partout : ecoute, reflechit [Et les serveurs ?]',
  '§ sans connexion : fini raccroche',
  '§ durée : 0 à l’ouverture, 1 après une seconde, 1 gardée',
  '§ étrangères : aucune aucune aucune',
  '§ paroles : 199 entière, …mot0024 à fin, 316',
];

async function jouer(commande: string, args: string[]): Promise<{ lignes: string[]; erreurs: string; statut: number | null; s: Awaited<ReturnType<typeof serveurDirect>> }> {
  const s = await serveur();
  try {
    return await new Promise((ok) => {
      const p = spawn(commande, [...args, String(s.port)]);
      let sortie = '', erreurs = '';
      p.stdout.on('data', (d) => { sortie += d; });
      p.stderr.on('data', (d) => { erreurs += d; });
      p.on('close', (statut) => ok({ lignes: sortie.split('\n').filter((l) => l.startsWith('§')), erreurs: (sortie + erreurs).split('\n').filter((l) => /error|exception/i.test(l)).slice(0, 8).join('\n'), statut, s }));
    });
  } finally {
    await s.arreter();
  }
}

function verifier(r: Awaited<ReturnType<typeof jouer>>): void {
  expect(r.statut, r.erreurs).toBe(0);
  expect(r.lignes).toEqual(ATTENDU);
  const c = r.s.conversations;
  // Le refus du micro et les adresses étrangères n'ouvrent aucune connexion.
  expect(c.map((x) => new URL(x.url, 'http://x').searchParams.get('conversation'))).toEqual(['complete', 'demesure', 'abime', 'silence', 'quota', 'coupure', 'jeton', 'jeton', 'partout']);
  for (const x of c) {
    expect(x.url).not.toMatch(/jeton-secret/);
    expect(x.url).toContain('lang=fr');
    expect(x.entetes.authorization).toMatch(/^Bearer jeton-secret-\d$/);
  }
  expect(c.at(-3)!.entetes.authorization).toBe('Bearer jeton-secret-1');
  // La page quittée n'a rien fermé, et l'écrit est parti une fois ; ni le vide, ni ce qui vient après la fin.
  expect(c.at(-1)!.recus.filter((m) => m.type === 'text')).toEqual([{ type: 'text', text: 'Et les serveurs ?' }]);
  expect(c.at(-2)!.entetes.authorization).toBe('Bearer jeton-secret-2');
  // Le micro coupé n'envoie plus rien ; la conversation se termine par « end ».
  const types = c[0]!.recus.map((m) => m.type);
  expect(types.slice(types.indexOf('mute'))).toEqual(['mute', 'end']);
  expect(c[0]!.recus.filter((m) => m.type === 'audio').length).toBeGreaterThan(1);
}

const dotnet = process.env.HUMALIS_DOTNET || 'dotnet';
it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('la conversation produite pour Windows, exécutée (dotnet)', async () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-voix-cs-'));
  try {
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup></Project>\n');
    writeFileSync(join(d, 'Voix.cs'), VOIX_CS);
    writeFileSync(join(d, 'Bouchons.cs'), `using System;\nusing System.Collections.Generic;\nusing System.Globalization;\nusing System.Linq;\nusing System.Text.Json;\nusing System.Threading.Tasks;\nnamespace Humalis;\n${ADRESSES_AVEC_VALEURS_CS}\n${BOUCHONS_CS}`);
    writeFileSync(join(d, 'Programme.cs'), PROGRAMME_CS);
    verifier(await jouer(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false', '--']));
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}, 300_000);

const swiftc = process.env.HUMALIS_SWIFTC ?? 'swiftc';
it.skipIf(process.platform !== 'darwin' || spawnSync(swiftc, ['--version']).status !== 0)('la conversation produite pour Apple, exécutée (swiftc)', async () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-voix-swift-'));
  try {
    writeFileSync(join(d, 'Voix.swift'), VOIX_SWIFT);
    writeFileSync(join(d, 'Bouchons.swift'), `import Foundation\n${ADRESSES_SWIFT}\n${BOUCHONS_SWIFT}`);
    writeFileSync(join(d, 'main.swift'), PROGRAMME_SWIFT);
    const c = spawnSync(swiftc, ['-swift-version', '5', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'Voix.swift'), join(d, 'Bouchons.swift'), join(d, 'main.swift')], { encoding: 'utf8' });
    expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 8).join('\n')).toBe(0);
    verifier(await jouer(join(d, 'essai'), []));
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}, 300_000);

const jvm = outilsJvm();
it.skipIf('raison' in jvm)('les paroles produites pour Android, exécutées (Kotlin)', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-voix-kt-'));
  try {
    writeFileSync(join(d, 'Essai.kt'), `${/fun finDuTexte[\s\S]*?\n    \}\n/.exec(VOIX_KT)![0]}
fun mots(n: Int) = (1..n).joinToString(" ") { "mot" + it.toString().padStart(4, '0') }
fun main() {
    val courte = finDuTexte(mots(25))
    val longue = finDuTexte(mots(62) + " fin")
    println("" + courte.length + " " + (courte == mots(25)) + ", " + longue.drop(1).take(7) + " a " + longue.takeLast(3) + ", " + longue.length)
}
`);
    expect(executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt').trim()).toBe('199 true, mot0024 a fin, 316');
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}, 240_000);

const BOUCHONS_CS = String.raw`
public class Fiche : Dictionary<string, object?> { }
public sealed class ErreurHumalis : Exception { public ErreurHumalis(string m) : base(m) { } }
public sealed record Source(string Nom, string Adresse, bool Session = false, (string nom, string valeur)[]? Entetes = null, string? Jeton = null, string? PlaceJeton = null);
public sealed class Signal
{
    public object? Valeur;
    public Signal(object? depart = null) { Valeur = depart; }
    public object? Lire() => Valeur;
    public void Ecrire(object? v) => Valeur = v;
}
public static class Langues { public static string Actuelle => "fr"; }
public static class V
{
    public static object? Champ(object? o, string k) => o is Fiche f && f.TryGetValue(k, out var v) ? v : null;
    public static string T(object? o) => o?.ToString() ?? "";
    public static bool Oui(object? o) => o is true;
    public static string TexteNombreJs(double n) => n.ToString(CultureInfo.InvariantCulture);
    public static Fiche FicheDe(params (string, object?)[] paires) { var f = new Fiche(); foreach (var (k, v) in paires) f[k] = v; return f; }
    public static string EnJson(object? o) => JsonSerializer.Serialize(o);
    public static object? LireJson(string t)
    {
        try
        {
            using var d = JsonDocument.Parse(t);
            var f = new Fiche();
            foreach (var p in d.RootElement.EnumerateObject()) f[p.Name] = p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString() : null;
            return f;
        }
        catch (JsonException) { return null; }
    }
}
public static class Session
{
    public static int Renouvellements;
    public static bool Absente;
    public static string? Jeton => Absente ? null : "jeton-secret-" + (Renouvellements + 1);
    public static Task<string?> JetonNeuf(string? parti) { Renouvellements++; return Task.FromResult(Jeton); }
}
`;

const PROGRAMME_CS = String.raw`using System;
using System.Collections.Concurrent;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Humalis;

namespace Humalis
{
    /// Un faux son : un micro qui parle toutes les 50 ms, une voix qui dure ce que dure le son.
    internal sealed class SonDirectHumalis : IMoteurVoixHumalis
    {
        public static string Refus = "";
        public static SonDirectHumalis? Dernier;
        public int Joues;
        public bool Rendu;
        private long fin;
        private Timer? micro;
        public Task<string> Demarrer(Action<short[]> surMicro)
        {
            Dernier = this;
            if (Refus != "") return Task.FromResult(Refus);
            micro = new Timer(_ => surMicro(new short[800]), null, 50, 50);
            return Task.FromResult("");
        }
        public void Jouer(short[] sons) { Joues++; fin = Environment.TickCount64 + sons.Length / 24; }
        public void Vider() => fin = 0;
        public void Arreter() { Rendu = true; micro?.Dispose(); }
        public bool Parle => Environment.TickCount64 < fin;
        public double NiveauVoix => 0.8;
        public bool Annulation => true;
        public bool Perdu => false;
    }
}

/// Un seul fil, comme l'écran d'une application.
internal sealed class Ecran : SynchronizationContext
{
    private readonly BlockingCollection<(SendOrPostCallback, object?)> file = new();
    public override void Post(SendOrPostCallback d, object? s) => file.Add((d, s));
    public void Suivre(Task t) { t.ContinueWith(_ => file.CompleteAdding(), TaskScheduler.Default); foreach (var (d, s) in file.GetConsumingEnumerable()) d(s); t.GetAwaiter().GetResult(); }
}

public static class Programme
{
    private static object? appel;
    private static string Lu(string cle) => Convert.ToString(V.Champ(appel, cle), CultureInfo.InvariantCulture) ?? "";
    private static string Oui(bool b) => b ? "oui" : "non";
    private static async Task Jusqua(Func<bool> vrai) { for (var i = 0; i < 300 && !vrai(); i++) await Task.Delay(10); }
    private static Task Fini() => Jusqua(() => Lu("etat") == "fini");

    private static async Task Jouer(string port)
    {
        var source = new Source("api", "http://127.0.0.1:" + port + "/v1", true);
        void Ouvrir(string scene) => ConversationHumalis.Parler(source, "assistant/direct", new (string, object?)[] { ("conversation", scene) }, f => appel = f);

        SonDirectHumalis.Refus = "micro refuse";
        Ouvrir("refus");
        await Fini();
        Console.WriteLine("§ refus : " + Lu("etat") + " " + Lu("fin"));
        SonDirectHumalis.Refus = "";

        Ouvrir("complete");
        // Une seconde conversation est refusée tant que la première dure.
        Ouvrir("seconde");
        await Jusqua(() => Lu("etat") == "parle" && Lu("niveau") == "0.8");
        await Task.Delay(200);
        Console.WriteLine("§ complete : " + Lu("etat") + " [" + Lu("entendu") + "] [" + Lu("dit") + "] niveau " + Lu("niveau"));
        ConversationHumalis.CouperParole();
        Console.WriteLine("§ chut : " + Lu("etat"));
        await Task.Delay(100);
        ConversationHumalis.CouperMicro();
        await Task.Delay(200);
        Console.WriteLine("§ micro coupé : " + Oui(ConversationHumalis.MicroCoupe.Lire() is true));
        ConversationHumalis.Raccrocher();
        await Task.Delay(100);
        Console.WriteLine("§ raccroche : " + Lu("etat") + " " + Lu("fin") + ", son rendu " + Oui(SonDirectHumalis.Dernier!.Rendu));

        Ouvrir("demesure");
        await Fini();
        Console.WriteLine("§ demesure : " + Lu("etat") + " " + Lu("fin"));
        Ouvrir("abime");
        await Jusqua(() => Lu("dit") != "");
        Console.WriteLine("§ abime : " + Lu("etat") + " [" + Lu("dit") + "] sons " + SonDirectHumalis.Dernier!.Joues);
        ConversationHumalis.Raccrocher();
        foreach (var scene in new[] { "silence", "quota", "coupure" })
        {
            Ouvrir(scene);
            await Fini();
            Console.WriteLine("§ " + scene + " : " + Lu("etat") + " " + Lu("fin"));
        }
        Ouvrir("jeton");
        await Jusqua(() => Lu("etat") == "ecoute");
        Console.WriteLine("§ jeton : " + Lu("etat") + ", renouvelé " + Session.Renouvellements);
        ConversationHumalis.Raccrocher();
        await Task.Delay(100);
        ConversationHumalis.Parler(source, "assistant/direct", new (string, object?)[] { ("conversation", "partout") }, f => appel = f, partout: true);
        await Jusqua(() => Lu("etat") == "ecoute");
        ConversationHumalis.DeLaPage.Dispose();
        await Task.Delay(150);
        var apres = Lu("etat");
        ConversationHumalis.Ecrire("  ");
        ConversationHumalis.Ecrire(" Et les serveurs ? ");
        var debut = Lu("duree");
        Console.WriteLine("§ partout : " + apres + ", " + Lu("etat") + " [" + Lu("entendu") + "]");
        await Task.Delay(100);
        await Jusqua(() => Lu("duree") == "1");
        var seconde = Lu("duree");
        Session.Absente = true;
        await Fini();
        ConversationHumalis.Ecrire("trop tard");
        Session.Absente = false;
        Console.WriteLine("§ sans connexion : " + Lu("etat") + " " + Lu("fin"));
        await Task.Delay(1200);
        Console.WriteLine("§ durée : " + debut + " à l’ouverture, " + seconde + " après une seconde, " + Lu("duree") + " gardée");
        await Task.Delay(100);
        string A(string adresse) => ConversationHumalis.Adresse(source, adresse, Array.Empty<(string, object?)>()) is { } u && u.Host != "127.0.0.1" ? u.ToString() : "aucune";
        Console.WriteLine("§ étrangères : " + A("https://ailleurs.exemple/x") + " " + A("//ailleurs.exemple/x") + " " + A("@ailleurs.exemple/x"));

        string Mots(int n) => string.Join(" ", System.Linq.Enumerable.Range(1, n).Select(i => "mot" + i.ToString("0000", CultureInfo.InvariantCulture)));
        string courte = CalculsVoixHumalis.FinDuTexte(Mots(25)), longue = CalculsVoixHumalis.FinDuTexte(Mots(62) + " fin");
        Console.WriteLine("§ paroles : " + courte.Length + (courte == Mots(25) ? " entière, " : " coupée, ") + longue[..8] + " à " + longue[^3..] + ", " + longue.Length);
    }

    public static void Main(string[] args)
    {
        var ecran = new Ecran();
        SynchronizationContext.SetSynchronizationContext(ecran);
        ecran.Suivre(Jouer(args[^1]));
    }
}
`;

const BOUCHONS_SWIFT = String.raw`
enum ErreurHumalis: Error { case refus(String) }
let pasDeReponse = "rien"
func texteNombreJsHumalis(_ n: Double) -> String { String(n) }
enum ValeurHumalis: Codable, Hashable, Sendable {
    case rien, texte(String), nombre(Double), booleen(Bool), fiche([String: ValeurHumalis])
    init(from d: Decoder) throws {
        let c = try d.singleValueContainer()
        if let t = try? c.decode(String.self) { self = .texte(t) } else if let n = try? c.decode(Double.self) { self = .nombre(n) } else if let f = try? c.decode([String: ValeurHumalis].self) { self = .fiche(f) } else { self = .rien }
    }
    func encode(to e: Encoder) throws {}
}
struct SourceHumalis {
    enum Place { case autorisation, entete(String) }
    var adresse: String, session = true, entetes: [String: String] = [:], jeton: (valeur: String, place: Place)? = nil
}
enum Configuration { static let langueEnvoyee = "fr" }
@MainActor final class Session {
    static let commun = Session()
    var renouvellements = 0
    var absente = false
    var jeton: String? { absente ? nil : "jeton-secret-\(renouvellements + 1)" }
    func jetonNeuf(_ parti: String?) async -> String? { renouvellements += 1; return jeton }
}
@MainActor final class Serveur { static let commun = Serveur(); let sessionReseau = URLSession(configuration: .ephemeral) }
`;

const PROGRAMME_SWIFT = String.raw`import Foundation

@MainActor final class FauxSon: MoteurVoixHumalis {
    static var refus = false
    static var dernier: FauxSon?
    var joues = 0, rendu = false, fin = 0.0
    var minuterie: Task<Void, Never>?
    var quandPerdu: (@MainActor () -> Void)?
    let annulation = true, niveauVoix = 0.8
    var parle: Bool { ProcessInfo.processInfo.systemUptime < fin }
    func demarrer(_ surMicro: @escaping @MainActor ([Float], Double) -> Void) async throws {
        FauxSon.dernier = self
        if FauxSon.refus { throw MicroRefuseHumalis() }
        minuterie = Task { while !Task.isCancelled { try? await Task.sleep(for: .milliseconds(50)); if !Task.isCancelled { surMicro([Float](repeating: 0, count: 800), 16000) } } }
    }
    func jouer(_ sons: [Float], _ hz: Double) { joues += 1; fin = ProcessInfo.processInfo.systemUptime + Double(sons.count) / hz }
    func vider() { fin = 0 }
    func arreter() { rendu = true; minuterie?.cancel() }
}

@MainActor enum Recu { static var appel: [String: ValeurHumalis] = [:] }
@MainActor func lu(_ cle: String) -> String {
    switch Recu.appel[cle] { case .texte(let t)?: return t; case .nombre(let n)?: return String(n); default: return "" }
}
@MainActor func jusqua(_ vrai: () -> Bool) async { for _ in 0..<300 where !vrai() { try? await Task.sleep(for: .milliseconds(10)) } }
func pause(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }

@MainActor func paroles() {
    func mots(_ n: Int) -> String { (1...n).map { "mot" + String(repeating: "0", count: 4 - String($0).count) + String($0) }.joined(separator: " ") }
    let courte = CalculsVoixHumalis.finDuTexte(mots(25)), longue = CalculsVoixHumalis.finDuTexte(mots(62) + " fin")
    print("§ paroles : \(courte.count) \(courte == mots(25) ? "entière" : "coupée"), \(longue.prefix(8)) à \(longue.suffix(3)), \(longue.count)")
}

@MainActor func jouerTout() async {
    let c = ConversationHumalis.commune, source = SourceHumalis(adresse: "http://127.0.0.1:\(CommandLine.arguments.last!)/v1")
    func ouvrir(_ scene: String) { c.parler(source, "assistant/direct", [("conversation", scene)], moteur: FauxSon()) { f in if case .fiche(let x) = f { Recu.appel = x } } }
    FauxSon.refus = true
    ouvrir("refus"); await jusqua { lu("etat") == "fini" }
    print("§ refus : \(lu("etat")) \(lu("fin"))")
    FauxSon.refus = false
    ouvrir("complete"); ouvrir("seconde")
    await jusqua { lu("etat") == "parle" && lu("niveau") == "0.8" }
    await pause(200)
    print("§ complete : \(lu("etat")) [\(lu("entendu"))] [\(lu("dit"))] niveau \(lu("niveau"))")
    c.couperParole()
    print("§ chut : \(lu("etat"))")
    await pause(100)
    c.couperMicro()
    await pause(200)
    print("§ micro coupé : \(c.microCoupe ? "oui" : "non")")
    c.raccrocher()
    await pause(100)
    print("§ raccroche : \(lu("etat")) \(lu("fin")), son rendu \(FauxSon.dernier!.rendu ? "oui" : "non")")
    ouvrir("demesure"); await jusqua { lu("etat") == "fini" }
    print("§ demesure : \(lu("etat")) \(lu("fin"))")
    ouvrir("abime"); await jusqua { lu("dit") != "" }
    print("§ abime : \(lu("etat")) [\(lu("dit"))] sons \(FauxSon.dernier!.joues)")
    c.raccrocher()
    for scene in ["silence", "quota", "coupure"] {
        ouvrir(scene); await jusqua { lu("etat") == "fini" }
        print("§ \(scene) : \(lu("etat")) \(lu("fin"))")
    }
    ouvrir("jeton"); await jusqua { lu("etat") == "ecoute" }
    print("§ jeton : \(lu("etat")), renouvelé \(Session.commun.renouvellements)")
    c.raccrocher()
    await pause(100)
    var vie: [String] = []
    c.parler(source, "assistant/direct", [("conversation", "partout")], partout: true, activite: (debut: { vie.append("debut") }, fin: { vie.append("fin") }), moteur: FauxSon()) { f in if case .fiche(let x) = f { Recu.appel = x } }
    await jusqua { lu("etat") == "ecoute" }
    c.raccrocherAvecLaPage()
    await pause(150)
    let apres = lu("etat")
    c.ecrire("  ")
    c.ecrire(" Et les serveurs ? ")
    let debut = lu("duree")
    print("§ partout : \(apres), \(lu("etat")) [\(lu("entendu"))]")
    await pause(100)
    await jusqua { lu("duree") == "1.0" }
    let seconde = lu("duree")
    Session.commun.absente = true
    await jusqua { lu("etat") == "fini" }
    c.ecrire("trop tard")
    Session.commun.absente = false
    print("§ sans connexion : \(lu("etat")) \(lu("fin"))")
    await pause(1200)
    print("§ durée : \(debut) à l’ouverture, \(seconde) après une seconde, \(lu("duree")) gardée".replacingOccurrences(of: ".0", with: ""))
    if vie != ["debut", "fin"] { print("§ activité : \(vie)") }
    await pause(100)
    func a(_ adresse: String) -> String { ((try? EchangeHumalis.adresse(source, adresse, [])).flatMap { $0.host == "127.0.0.1" ? nil : $0.absoluteString }) ?? "aucune" }
    print("§ étrangères : \(a("https://ailleurs.exemple/x")) \(a("//ailleurs.exemple/x")) \(a("@ailleurs.exemple/x"))")
}
await jouerTout()
paroles()
exit(0)
`;
