import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { REFUS_REPONSE_ONNX_LONGUE, REFUS_REPONSE_ONNX_NULLE, REFUS_TEXTE_NUL } from '../../src/cibles/commun/ia-appareil.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';

// Revue 4.1.0 : un texte C s'arrête au premier caractère nul. Un classeur sur l'appareil jugeait donc un début de texte, et
// un programme en C ouvrait (ou écrasait) un autre fichier que celui qu'il nommait. Le texte est refusé, jamais coupé.

const IA = `ia "tri" sur l'appareil avec le modele "modeles/tri.onnx"
ia "redige" sur l'appareil avec le modele "modeles/petit.gguf"

page "tri" :
    titre "Tri"
    variable rangee = ""
    variable reponse = ""
    texte "{rangee} {reponse}"
    bouton "Trier"
    quand l'utilisateur clique sur "Trier" :
        demander a ia "tri" "Bonjour" dans rangee
        demander a ia "redige" "Bonjour" dans reponse
`;

function application(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
}

const avec = (dossier: string, travail: (d: string) => void) => {
  const d = mkdtempSync(join(tmpdir(), dossier));
  try { travail(d); } finally { rmSync(d, { recursive: true, force: true }); }
};

describe('revue 4.1.0 : le caractère nul est refusé avant un modèle sur l\'appareil', () => {
  it('web : la question, et une réponse nulle ou de 64 Kio ; 65 535 octets et les accents passent', async () => {
    const js = genererProjetMoteur(application(IA), { nom: 'tri', source: 'tri.humalis' }).get('src/humalis/ia-appareil.js')!;
    const corps = js.slice(js.indexOf('function refuserTexteNul'), js.indexOf('export async function demanderIaAppareil'));
    expect(corps).toContain('async function executerOnnx');
    const outils = new Function('lireReglageModele', 'telechargerModeleVerifie', 'cacheWllama', `${corps}; return { executerOnnx, executerGguf };`)(
      async () => ({ sha256: 'x' }), async () => new Uint8Array(), new Map(),
    ) as { executerOnnx: (c: string, i: string, s: (t: string) => void) => Promise<void>; executerGguf: (c: string, i: string, k: string, sc: undefined, n: undefined, s: (t: string) => void) => Promise<void> };
    const recus: string[] = [];
    const global = globalThis as Record<string, unknown>;
    let reponse = 'horaires';
    let appels = 0;
    global.__humalisMoteurOnnx = async ({ surTexte }: { surTexte: (t: string) => void }) => { appels++; surTexte(reponse); };
    global.__humalisMoteurGguf = async () => { appels++; return 'non'; };
    try {
      const trier = (t: string) => outils.executerOnnx('m', t, (x) => recus.push(x));
      await expect(trier('bonjour\0cache')).rejects.toThrow(REFUS_TEXTE_NUL);
      await expect(outils.executerGguf('m', 'bonjour\0cache', '', undefined, undefined, (x) => recus.push(x))).rejects.toThrow(REFUS_TEXTE_NUL);
      await expect(outils.executerGguf('m', 'bonjour', 'consigne\0', undefined, undefined, (x) => recus.push(x))).rejects.toThrow(REFUS_TEXTE_NUL);
      expect(appels, 'aucun moteur n\'a été appelé').toBe(0);
      await trier('Été à Noël 🎄');
      expect(recus).toEqual(['horaires']);
      for (const [texte, refus] of [['a'.repeat(65_536), REFUS_REPONSE_ONNX_LONGUE], ['é'.repeat(32_768), REFUS_REPONSE_ONNX_LONGUE], ['avant\0apres', REFUS_REPONSE_ONNX_NULLE]] as const) {
        reponse = texte;
        await expect(trier('x')).rejects.toThrow(refus);
      }
      expect(recus, 'rien de coupé n\'est montré').toEqual(['horaires']);
      reponse = 'a'.repeat(65_535);
      await trier('x');
      expect(recus[1]).toHaveLength(65_535);
    } finally {
      delete global.__humalisMoteurOnnx;
      delete global.__humalisMoteurGguf;
    }
  });

  it.skipIf(process.platform !== 'darwin')('Apple : le refus écrit en Swift, exécuté', () => {
    const { fichiers } = genererProjetApple(application(IA), { nom: 'tri', source: 'tri.humalis' });
    const swift = [...fichiers].find(([c]) => c.endsWith('IaAppareil.swift'))![1] as string;
    const aide = /func refuserTexteNul\([\s\S]*?\n\}\n/.exec(swift)![0];
    expect(swift).toContain('try refuserTexteNul([consigne, invite])');
    expect(swift).toContain('try refuserTexteNul([entree])');
    avec('humalis-r410-nul-swift-', (d) => {
      writeFileSync(join(d, 'main.swift'), `enum ErreurHumalis: Error { case refus(String) }\n${aide}
func essai(_ t: [String]) -> String { do { try refuserTexteNul(t); return "permis" } catch ErreurHumalis.refus(let m) { return m } catch { return "?" } }
print(essai(["Été à Noël 🎄", ""])); print(essai(["bonjour\\0cache"])); print(essai(["a", "\\0"]))\n`);
      const r = spawnSync('swiftc', ['-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['permis', REFUS_TEXTE_NUL, REFUS_TEXTE_NUL]);
    });
  }, 120_000);

  it.skipIf(!process.env.HUMALIS_DOTNET)('Windows : le refus écrit en C#, exécuté par .NET', () => {
    const { fichiers } = genererProjetWindows(application(IA), { nom: 'tri', source: 'tri.humalis' });
    const cs = fichiers.get('Humalis/IaAppareil.cs') as string;
    const aide = /internal static class TexteNulHumalis\n\{[\s\S]*?\n\}\n/.exec(cs)![0];
    expect(cs).toContain('TexteNulHumalis.Refuser(consigne ?? "", invite);');
    expect(cs).toContain('TexteNulHumalis.Refuser(entree);');
    avec('humalis-r410-nul-cs-', (d) => {
      writeFileSync(join(d, 'essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Essai.cs'), `Console.OutputEncoding = System.Text.Encoding.UTF8;
foreach (var t in new[] { new[] { "Été à Noël 🎄", "" }, new[] { "bonjour\\0cache" }, new[] { "a", "\\0" } })
{
    try { TexteNulHumalis.Refuser(t); Console.WriteLine("permis"); } catch (ErreurHumalis e) { Console.WriteLine(e.Message); }
}
public sealed class ErreurHumalis(string m) : Exception(m);
${aide}`);
      const r = spawnSync(process.env.HUMALIS_DOTNET!, ['run', '--project', d], { encoding: 'utf8', cwd: d });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.trim().split(/\r?\n/)).toEqual(['permis', REFUS_TEXTE_NUL, REFUS_TEXTE_NUL]);
    });
  }, 180_000);

  it('Android : la télémétrie est coupée avant l\'environnement ONNX, les textes sont contrôlés avant les moteurs', () => {
    const { fichiers } = genererProjetAndroid(application(IA), { nom: 'tri', source: 'tri.humalis' });
    const kt = [...fichiers].find(([c]) => c.endsWith('IaAppareil.kt'))![1] as string;
    const coupe = kt.indexOf('android.system.Os.setenv("ORT_DISABLE_TELEMETRY", "1", true)');
    expect(coupe).toBeGreaterThan(0);
    expect(kt.indexOf('OrtEnvironment.getEnvironment()')).toBeGreaterThan(coupe);
    expect(kt.split('OrtEnvironment.getEnvironment()')).toHaveLength(2);
    expect(kt).toContain('refuserTexteNul(listOf(consigne ?: "", invite))');
    expect(kt).toContain('refuserTexteNul(listOf(complet))');
    expect(kt).not.toContain('sortie.take(');
    const manifeste = fichiers.get('app/src/main/AndroidManifest.xml') as string;
    expect(manifeste).toContain('xmlns:tools="http://schemas.android.com/tools"');
    expect(manifeste).toMatch(/android:name="ai\.onnxruntime\.TelemetryInitializer"\s+android:authorities="\$\{applicationId\}\.onnxruntime_telemetry_initializer"\s+tools:node="remove"/);
    const sans = genererProjetAndroid(application('page "a" :\n    titre "A"\n'), { nom: 'a', source: 'a.humalis' }).fichiers.get('app/src/main/AndroidManifest.xml') as string;
    expect(sans).not.toMatch(/onnx|xmlns:tools/);
  });
});

describe('revue 4.1.0 : un programme en C n\'ouvre jamais un autre fichier que celui qu\'il nomme', () => {
  const PROGRAMME = `programme :
    variable brut = ""
    variable lu = ""
    lire le fichier "recu.json" dans brut
    variable recu = lire json brut
    essayer :
        lire le fichier "{recu.nom}.txt" dans lu
        afficher "LU {lu}"
    si erreur :
        afficher "refus"
    essayer :
        ecrire "ecrase" dans le fichier "{recu.nom}.csv"
        afficher "ECRIT"
    si erreur :
        afficher "refus"
    essayer :
        supprimer le fichier "{recu.nom}.tmp"
        afficher "SUPPRIME"
    si erreur :
        afficher "refus"
    lire le fichier "note d'été.txt" dans lu
    afficher lu
`;

  for (const natif of [true, false]) {
    it(`cible programme${natif ? ' --natif (C)' : ' (Node)'} : lire, écrire et supprimer sont refusés, un nom accentué passe`, () => {
      avec('humalis-r410-nul-prog-', (d) => {
        writeFileSync(join(d, 'p.humalis'), PROGRAMME);
        const r = spawnSync(process.execPath, [resolve('dist/cli.js'), 'compile', 'p.humalis', '--cible', 'programme', ...(natif ? ['--natif'] : []), '--sortie', 'sortie'], { cwd: d, encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
        const ici = join(d, 'donnees');
        mkdirSync(ici);
        writeFileSync(join(ici, 'secret.env'), 'SECRET');
        writeFileSync(join(ici, "note d'été.txt"), 'bonjour');
        writeFileSync(join(ici, 'recu.json'), '{"nom":"secret.env\\u0000"}');
        const e = natif ? spawnSync(join(d, 'sortie', 'programme'), { cwd: ici, encoding: 'utf8' }) : spawnSync(process.execPath, [join(d, 'sortie', 'programme.mjs')], { cwd: ici, encoding: 'utf8' });
        expect(e.status, e.stdout + e.stderr).toBe(0);
        expect(e.stdout.trim().split('\n')).toEqual(['refus', 'refus', 'refus', 'bonjour']);
        expect(existsSync(join(ici, 'secret.env'))).toBe(true);
        expect(readFileSync(join(ici, 'secret.env'), 'utf8')).toBe('SECRET');
      });
    }, 120_000);
  }
});
