/**
 * Revue 4.1.0 — Cible Windows, Constat 3 (Attaquant 2 & 3 : parseurs binaires 3D et frontière P/Invoke C# ↔ C) :
 * - `Jeux3D.cs` (`SondesHumalis.Lire`, `ChargerKtx2`) :
 *   longueur d'en-tête négative/hors limites, dépassement d'entier (`lues * nb * 24`),
 *   troncature `ulong -> int` dans KTX2 (`nivOff` / `nivLen`), bombe ZLib sans plafond ;
 * - `Vision.cs` :
 *   `CharSet.Ansi` au lieu de `LPUTF8Str`, absence de garde `\0` avant P/Invoke (`VisionTaches`, `VisionObjets`),
 *   troncature `nuint -> int` (`(int)taille`, `(int)nb`) ;
 * - `Symbolique.cs` :
 *   absence de `SansNul` sur `SymboleAsync` et `DecimalAsync` devant `hs_symbole` / `hs_decimal_texte`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { preparerEnveloppeSymEngine, trouverLibSymEngineNative } from '../../src/cibles/commun/symbolique-natif.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { SYMBOLIQUE_CS } from '../../src/cibles/windows/symbolique.js';
import { VISION_CS } from '../../src/cibles/windows/vision.js';
import { chargerLumiere3d } from '../../src/ri/lumiere/index.js';
import { pourLaCible } from '../../src/ri/plateforme.js';

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const DOTNET_PRET = (spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout ?? '').split('\n').some((l) => /^10\./.test(l));
const SYMENGINE = trouverLibSymEngineNative();

const racine = mkdtempSync(join(tmpdir(), 'humalis-r410-bin-'));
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

function executerBinaire(dossier: string, args: string[] = []): string {
  const dll = join(dossier, 'bin', 'Debug', 'net10.0', 'Essai.dll');
  const r = spawnSync(DOTNET, [dll, ...args], {
    cwd: dossier,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
  });
  if (r.status !== 0) throw new Error(`Essai.dll (${r.status}) :\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows Constat 3 : parseurs binaires 3D et frontières P/Invoke', () => {
  it('Symbolique.cs refuse U+0000 dans SymboleAsync et DecimalAsync avant C', () => {
    if (!SYMENGINE) return;
    const appDir = join(racine, 'sym-app');
    mkdirSync(appDir, { recursive: true });
    const sym = preparerEnveloppeSymEngine({ horsLigne: true });
    execFileSync('c++', ['-dynamiclib', '-o', join(appDir, 'humalis-symbolique.dylib'), sym.objetWrapper, ...sym.drapeauxLien], { stdio: 'pipe' });

    const projet = genererProjetWindows(
      pourLaCible(compiler('programme :\n    afficher "ok"\n').application!, 'windows'),
      { nom: 'essai', source: 'essai.humalis' },
    ).fichiers;

    const programCs = `using System;
using System.Threading.Tasks;
using Humalis;

static async Task<string> Tester(Func<Task<object?>> f)
{
    try { var r = await f(); return "OK:" + r; }
    catch (Exception e) { return "REFUS:" + e.Message.Replace("\\n", " "); }
}

Console.WriteLine("sym_nul=" + await Tester(() => SymboliqueHumalis.SymboleAsync("x\\0+1", 1)));
Console.WriteLine("dec_nul=" + await Tester(() => SymboliqueHumalis.DecimalAsync("1\\09", 1)));
Console.WriteLine("sym_sain=" + await Tester(() => SymboliqueHumalis.SymboleAsync("alpha", 1)));
Console.WriteLine("dec_sain=" + await Tester(() => SymboliqueHumalis.DecimalAsync("1.25", 1)));
`;

    compilerProjetCSharp(
      appDir,
      {
        'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
        'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
        'Symbolique.cs': SYMBOLIQUE_CS,
        'Program.cs': programCs,
      },
      ['humalis-symbolique.dylib'],
    );

    const res = Object.fromEntries(
      executerBinaire(appDir).trim().split('\n').map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1)];
      }),
    );

    expect(res.sym_nul).toMatch(/^REFUS:.*U\+0000|caractère nul/i);
    expect(res.dec_nul).toMatch(/^REFUS:.*U\+0000|caractère nul/i);
    expect(res.sym_sain).toBe('OK:alpha');
    expect(res.dec_sain).toBe('OK:5/4');
  }, 180_000);

  it('Vision.cs utilise LPUTF8Str, refuse U+0000 et refuse les tailles/comptes nuint tronqués par (int)', () => {
    const appDir = join(racine, 'vis-pinvoke');
    mkdirSync(appDir, { recursive: true });

    // Petite bibliothèque C factice pour éprouver le vrai ABI P/Invoke C# <-> C.
    const mockC = `
#include <stdlib.h>
#include <stdint.h>
#include <string.h>

typedef struct { double cx, cy, surf; int bx, by, bw, bh; } HumalisTache;
static int g_img = 42;
static char g_last_color[256] = {0};

void* hv_decoder(const uint8_t* o, size_t n, uint8_t* err, size_t ne) { (void)o; (void)n; (void)err; (void)ne; return &g_img; }
void hv_liberer_image(void* p) { (void)p; }
int hv_largeur(void* p) { (void)p; return 4; }
int hv_hauteur(void* p) { (void)p; return 4; }
void* hv_gris(void* p, uint8_t* err, size_t ne) { (void)p; (void)err; (void)ne; return &g_img; }
int hv_encoder(void* p, const char* ext, void** out, size_t* taille, uint8_t* err, size_t ne) {
  (void)p; (void)ext; (void)err; (void)ne;
  uint8_t* buf = (uint8_t*)malloc(16);
  memset(buf, 7, 16);
  *out = buf;
  *taille = (size_t)0x100000004ULL; // tronqué à 4 par un cast (int) naïf !
  return 0;
}
void hv_liberer_octets(void* p) { free(p); }
int hv_taches(void* p, const char* couleur, double tol, void** out, size_t* nb, uint8_t* err, size_t ne) {
  (void)p; (void)tol; (void)err; (void)ne;
  strncpy(g_last_color, couleur ? couleur : "", sizeof(g_last_color) - 1);
  g_last_color[sizeof(g_last_color) - 1] = 0;
  HumalisTache* t = (HumalisTache*)calloc(1, sizeof(HumalisTache));
  t[0].surf = (double)strlen(g_last_color);
  *out = t;
  *nb = (couleur && strcmp(couleur, "BEAUCOUP") == 0) ? (size_t)0x100000001ULL : 1;
  return 0;
}
void hv_liberer_taches(void* p) { free(p); }
`;
    writeFileSync(join(appDir, 'mock_vision.c'), mockC);
    execFileSync('cc', ['-O2', '-dynamiclib', join(appDir, 'mock_vision.c'), '-o', join(appDir, 'humalis-vision.dylib')], { stdio: 'pipe' });

    const projet = genererProjetWindows(
      pourLaCible(compiler('programme :\n    afficher "ok"\n').application!, 'windows'),
      { nom: 'essai', source: 'essai.humalis' },
    ).fichiers;

    const programCs = `using System;
using Humalis;

static string Tester(Func<string> f)
{
    try { return "OK:" + f(); }
    catch (Exception e) { return "REFUS:" + e.GetType().Name + ":" + e.Message.Replace("\\n", " "); }
}

var fake = new byte[] { 1, 2, 3, 4 };
Console.WriteLine("tache_nul=" + Tester(() => V.VisionTaches(fake, "rouge\\0noir").Count.ToString()));
Console.WriteLine("tache_utf8=" + Tester(() => V.Champ(V.VisionTaches(fake, "éàç")[0], "surface")!.ToString()!));
Console.WriteLine("tache_nb_tronque=" + Tester(() => V.VisionTaches(fake, "BEAUCOUP").Count.ToString()));
Console.WriteLine("encoder_taille_tronquee=" + Tester(() => V.VisionGris(fake).Octets.Length.ToString()));
`;

    compilerProjetCSharp(
      appDir,
      {
        'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
        'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
        'Vision.cs': VISION_CS,
        'Program.cs': programCs,
      },
      ['humalis-vision.dylib'],
    );

    const res = Object.fromEntries(
      executerBinaire(appDir).trim().split('\n').map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1)];
      }),
    );

    expect(res.tache_nul).toMatch(/^REFUS:InvalidOperationException:.*nul/i);
    // En UTF-8, "éàç" fait 6 octets (CharSet.Ansi sous Windows ou cast tronqué ne préserve pas l'UTF-8).
    expect(res.tache_utf8).toBe('OK:6');
    expect(VISION_CS).not.toMatch(/CharSet\.Ansi/);
    expect(res.tache_nb_tronque).toMatch(/^REFUS:InvalidOperationException:.*volumineu|plafond|dépasse|invalide/i);
    expect(res.encoder_taille_tronquee).toMatch(/^REFUS:InvalidOperationException:.*taille|volumineu|plafond/i);
  }, 180_000);

  it('Jeux3D.cs (SondesHumalis.Lire & ChargerKtx2) rejette proprement troncatures, dépassements entiers et bombe ZLib', () => {
    const appDir = join(racine, 'j3d-app');
    mkdirSync(appDir, { recursive: true });

    const src = `page "patio" :
    variable moment = 17
    titre "Patio"
    scene 3d "patio" de 960 par 540 avec description "Patio" :
        camera a 0, 2, 8 regardant 0, 1, 0
        ciel avec heure moment
        lumiere indirecte qui suit le soleil
        plan a 0, 0, 0 de 12 par 12
`;
    const projet = genererProjetWindows(compiler(src).application!, { nom: 'patio', source: 'patio.humalis' }).fichiers;
    const jeuxCs = projet.get('Humalis/Jeux3D.cs') as string;
    // Les vraies sondes de cette scène, telles que la compilation les écrit (elles suivent le soleil : plusieurs heures).
    const vraiesSondes = Buffer.from([...chargerLumiere3d(compiler(src).application!, new Map(), { rayons: 16, passages: 1 }).medias.values()][0]!.contenu!, 'base64');
    mkdirSync(appDir, { recursive: true });
    writeFileSync(join(appDir, 'vraies.hlum'), vraiesSondes);

    // Extraction exacte du code produit pour SondesHumalis et ChargerKtx2 (avec bouchons minimaux D3D11 sans WPF).
    const debSondes = jeuxCs.indexOf('public sealed class SondesHumalis');
    const finSondes = jeuxCs.indexOf('\n/// <summary>\n/// « lumiere indirecte qui suit le soleil »', debSondes);
    const sliceSondes = jeuxCs.slice(debSondes, finSondes);

    const debKtx2 = jeuxCs.indexOf('    private static bool EstKtx2(byte[] b)');
    const finKtx2 = jeuxCs.indexOf('    private void AcquerirRessource(', debKtx2);
    const sliceKtx2 = jeuxCs.slice(debKtx2, finKtx2);

    const stubsCs = `using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;

namespace Humalis;

public enum Format { R16G16B16A16_Float, R8G8B8A8_UNorm, BC7_UNorm }
[Flags] public enum BindFlags { ShaderResource = 1, UnorderedAccess = 2, ConstantBuffer = 4 }
public enum FeatureLevel { Level_11_0 = 0xb000 }
public record Texture3DDescription(Format F, uint W, uint H, uint D, uint M, BindFlags B);
public record BufferDescription(int Size, BindFlags B);
public interface ID3D11Texture3D : IDisposable {}
public interface ID3D11ShaderResourceView : IDisposable { int Tag { get; } }
public interface ID3D11Buffer : IDisposable {}
public sealed class StubTex3D : ID3D11Texture3D { public void Dispose() {} }
public sealed class StubSrv : ID3D11ShaderResourceView { public int Tag { get; init; } public void Dispose() {} }
public sealed class StubBuf : ID3D11Buffer { public void Dispose() {} }
public interface ID3D11Device {
    FeatureLevel FeatureLevel { get; }
    ID3D11Texture3D CreateTexture3D(Texture3DDescription d);
    ID3D11ShaderResourceView CreateShaderResourceView(ID3D11Texture3D t);
    ID3D11Buffer CreateBuffer(BufferDescription d);
}
public interface ID3D11DeviceContext {
    void UpdateSubresource<T>(T[] d, ID3D11Buffer b);
    void UpdateSubresource(ID3D11Texture3D t, int s, object? box, IntPtr ptr, uint l, uint tr);
    void PSSetShaderResource(uint slot, ID3D11ShaderResourceView? srv);
    void PSSetConstantBuffer(uint slot, ID3D11Buffer? cb);
}
public sealed class StubDevice : ID3D11Device {
    public FeatureLevel FeatureLevel => FeatureLevel.Level_11_0;
    public ID3D11Texture3D CreateTexture3D(Texture3DDescription d) => new StubTex3D();
    public ID3D11ShaderResourceView CreateShaderResourceView(ID3D11Texture3D t) => new StubSrv();
    public ID3D11Buffer CreateBuffer(BufferDescription d) => new StubBuf();
}
public sealed class StubCtx : ID3D11DeviceContext {
    public void UpdateSubresource<T>(T[] d, ID3D11Buffer b) {}
    public void UpdateSubresource(ID3D11Texture3D t, int s, object? box, IntPtr ptr, uint l, uint tr) {}
    public void PSSetShaderResource(uint slot, ID3D11ShaderResourceView? srv) {}
    public void PSSetConstantBuffer(uint slot, ID3D11Buffer? cb) {}
}
public sealed class SuiviSoleilHumalis : IDisposable {
    public static SuiviSoleilHumalis? Creer(params object?[] _) => null;
    public void Pas(ID3D11DeviceContext ctx, double h, double[] dirSoleil, float[] couleurSoleil, float nuages, Func<double, ushort[]> melange) {}
    public void Dispose() {}
}
public static class TranscodeurKtx2Humalis {
    public static Func<byte[], int, (int W, int H, int Format, byte[] Donnees, (int, int, int, int)[] Niveaux)?>? Transcoder;
}

${sliceSondes}

public sealed class LanceurKtx2
{
    public int DernieresLargeurs;
    private ID3D11ShaderResourceView Texture(byte[] donnees, int l, int h, Format fmt, int ligne, bool genererMips)
    {
        DernieresLargeurs = l;
        return new StubSrv { Tag = donnees.Length };
    }
    private ID3D11ShaderResourceView TextureNiveaux(byte[] donnees, int l, int h, Format fmt, (int W, int H, int Off, int Len)[] niveaux, bool compresse)
        => new StubSrv { Tag = donnees.Length };
${sliceKtx2}
    public ID3D11ShaderResourceView? Charger(byte[] b) => ChargerKtx2(b);
}
`;

    // Construit une vraie bombe zlib (20 Mo de zéros pour une texture annoncée 2x2) + un KTX2 valide 2x2.
    const bombeZlib = deflateSync(Buffer.alloc(20 * 1024 * 1024, 0x41));
    const valideZlib = deflateSync(Buffer.alloc(16, 0x7f));
    const ktx2Sig = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
    function faireKtx2(w: number, h: number, supercomp: number, nivOffBig: bigint, nivLenBig: bigint, payload: Buffer): Buffer {
      const hdr = Buffer.alloc(104);
      ktx2Sig.copy(hdr, 0);
      hdr.writeUInt32LE(37, 12); // vkFormat RGBA8
      hdr.writeUInt32LE(w, 20);
      hdr.writeUInt32LE(h, 24);
      hdr.writeUInt32LE(supercomp, 44);
      hdr.writeBigUInt64LE(nivOffBig, 80);
      hdr.writeBigUInt64LE(nivLenBig, 88);
      return Buffer.concat([hdr, payload]);
    }
    const bBombe = faireKtx2(2, 2, 3, 104n, BigInt(bombeZlib.length), bombeZlib);
    const bTronque64 = faireKtx2(2, 2, 0, 104n, 0x1_0000_0004n, Buffer.alloc(16, 1));
    const bValide = faireKtx2(2, 2, 3, 104n, BigInt(valideZlib.length), valideZlib);

    const programCs = `using System;
using System.IO;
using System.Text;
using Humalis;

static string Appel(Func<string> f)
{
    try { return f(); }
    catch (Exception e) { return "EXC:" + e.GetType().Name + ":" + e.Message; }
}

var dev = new StubDevice();
var ctx = new StubCtx();

// 1. .hlum avec longueur négative
var hlumNeg = new byte[16];
Encoding.ASCII.GetBytes("HLUM").CopyTo(hlumNeg, 0);
BitConverter.GetBytes(-1).CopyTo(hlumNeg, 8);
Console.WriteLine("hlum_neg=" + Appel(() => SondesHumalis.Lire(hlumNeg, dev, ctx, false) is null ? "NULL" : "NON_NULL"));

// 2. .hlum avec overflow entier sur lues * nb * 24 + nb * 4
var jsonOv = """{"origine":[0,0,0],"pas":1.0,"n":[2,2,2],"sondes":8,"heures":[""" + string.Join(",", System.Linq.Enumerable.Repeat("1", 11184811)) + """]}""";
// Plus court: on injecte juste un petit JSON avec sondes=1000000 et heures=[0,0,...,0] -> overflow int ou ArgumentException ?
// Utilisons sondes=0x10000001 (268435457), heures=[0] : lues*nb*24 = 268435457 * 24 = overflow negatif !
var jsonSondesOv = Encoding.UTF8.GetBytes("""{"origine":[0,0,0],"pas":1.0,"n":[1,1,1],"sondes":268435457,"heures":[0]}""");
var hlumOv = new byte[12 + jsonSondesOv.Length + 64];
Encoding.ASCII.GetBytes("HLUM").CopyTo(hlumOv, 0);
BitConverter.GetBytes(jsonSondesOv.Length).CopyTo(hlumOv, 8);
jsonSondesOv.CopyTo(hlumOv, 12);
Console.WriteLine("hlum_overflow=" + Appel(() => SondesHumalis.Lire(hlumOv, dev, ctx, false) is null ? "NULL" : "NON_NULL"));

// 2b. .hlum sain (1 sonde, 1 heure)
var jsonSain = Encoding.UTF8.GetBytes("""{"origine":[0,0,0],"pas":1.0,"n":[1,1,1],"sondes":1,"heures":[0]}""");
var hlumSain = new byte[12 + jsonSain.Length + 24 + 4];
Encoding.ASCII.GetBytes("HLUM").CopyTo(hlumSain, 0);
BitConverter.GetBytes(jsonSain.Length).CopyTo(hlumSain, 8);
jsonSain.CopyTo(hlumSain, 12);
Console.WriteLine("hlum_valide=" + Appel(() => SondesHumalis.Lire(hlumSain, dev, ctx, false) is not null ? "OK" : "NULL"));

// 2c. Les vraies sondes de la compilation, puis les mêmes coupées avant la fin de leurs données
var vraies = File.ReadAllBytes(args[0]);
Console.WriteLine("hlum_vraies=" + Appel(() => SondesHumalis.Lire(vraies, dev, ctx, false) is not null ? "OK" : "NULL"));
Console.WriteLine("hlum_coupees=" + Appel(() => SondesHumalis.Lire(vraies[..(vraies.Length / 2)], dev, ctx, false) is null ? "NULL" : "NON_NULL"));

// 3. KTX2 avec ulong nivLen tronqué par (int)
var lk = new LanceurKtx2();
var bTronque = Convert.FromBase64String("${bTronque64.toString('base64')}");
Console.WriteLine("ktx2_tronque64=" + Appel(() => lk.Charger(bTronque) is null ? "NULL" : "CHARGEE"));

// 4. KTX2 bombe zlib (2x2 = 16 octets attendus, flux de 20 Mo !)
var bBombe = Convert.FromBase64String("${bBombe.toString('base64')}");
Console.WriteLine("ktx2_bombe=" + Appel(() => lk.Charger(bBombe) is { } r ? "CHARGEE:" + r.Tag : "NULL"));

// 5. KTX2 zlib valide (2x2 RGBA = 16 octets)
var bValide = Convert.FromBase64String("${bValide.toString('base64')}");
Console.WriteLine("ktx2_valide=" + Appel(() => lk.Charger(bValide) is { } r ? "OK:" + r.Tag : "NULL"));
`;

    compilerProjetCSharp(appDir, {
      'Stubs3D.cs': stubsCs,
      'Program.cs': programCs,
    });

    const res = Object.fromEntries(
      executerBinaire(appDir, [join(appDir, 'vraies.hlum')]).trim().split('\n').map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1)];
      }),
    );

    expect(res.hlum_neg).toBe('NULL');
    expect(res.hlum_overflow).toBe('NULL');
    expect(res.hlum_valide).toBe('OK');
    expect(vraiesSondes.length).toBeGreaterThan(10_000);
    expect(res.hlum_vraies).toBe('OK');
    expect(res.hlum_coupees).toBe('NULL');
    expect(res.ktx2_tronque64).toBe('NULL');
    // Seuls les 16 octets de la texture annoncée (2 × 2) sont dépliés, jamais les 20 Mo.
    expect(res.ktx2_bombe).toBe('CHARGEE:16');
    expect(res.ktx2_valide).toBe('OK:16');
  }, 180_000);
});
