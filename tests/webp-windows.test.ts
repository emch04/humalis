import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { WEBP_CS } from '../src/cibles/windows/bibliotheque/webp.js';

// Vu sur un Windows sans l'extension WebP de Microsoft : le décor d'une application restait vide. Chaque image, et l'empreinte de ses
// points (bleu, vert, rouge, opacité) tels que les donne le lecteur officiel, libwebp.
const CAS: [string, string, string][] = [
  ['avec perte', 'UklGRgYBAABXRUJQVlA4IPoAAADQBgCdASolAB0APslWoUynpSMiOrZoAPAZCWwAw2cy8Ox16CiaZCI4XlHOJ3o22nySuCvv3L+kNpNjYMR3gAAA/vquCb+0vm3cVjOFTx7kxi/CfegWI4ukyxQniwVS8esxOQo+YpsP/6+ipakAHuLGuUHUHelehkf6jUo/+FPMrMbBPYE9HpW+K/la9P8hfIbvvbnuxwO4wCnpFD+PW310AbrLebs3MzRKpAiTQfscQjau/36KGB+P4yfjQOG3aP7Tolbsm/VgU5ZVXFkoxuUq/37jl2tWQJCeozI9oFKAp4Y6tlBRgMm1UyQ0Y1TCWLcdsSCmTtyxgAAA', '37x29 379671998444fef8262f97800de9bc228f8c1ab747bf31677d3689abd1619e53'],
  ['avec perte et transparence', 'UklGRn4CAABXRUJQVlA4WAoAAAAQAAAAJwAAIAAAQUxQSKEAAAABR6AmkiQ1Fx5TTh7+IyJO63M/AbiNbNtp/vwO8LknRrYADR18IFT0C5B7iole3w7XQET/JyDfpXOuWuSoAhHb3C1AOi1A1ulm1enEITuR0xonaVZcVjntA91lq1yYVkHdLNxVudCqAJg217wAABH/kHcKkLNgnUB4KSAIgnWC4Hi5IpOsMWaRNRQAvPcpZw0PnvYxMaLn+zgIrPAU/CMOAABWUDggtgEAAFALAJ0BKigAIQA+tUyfS6ckIqGqtV1Q4BaJbAC1GsaQply9x/Bdoz9QGcA/Zn9gPdz/QDqt+pA3kZfgrQPcDLGvfAGVBLYLYqVGUVWty3rPczKtIv0tGRzeKFt1b3LZcM/BsAD+/EQ+7ONDmEzb0PQ68fWfiTpWXZVNcw+o2cFb2vj6TcN/4/EQXYCBjoqbjsVhbpX7S3nWDPjt/fbKPP1E4Tp+tjqeIvsEFz/2a+dS8YC1ucQVvBL5s/FT9e337RJ0oI+dTXH08inOuQ/9fZ/Uz4aELaYsu64S4EIF50i4Jzu1WfbMdmQV3nmsEOs1NRUYCwlk7HtQWLJPcJS6q3ejE1Xu3A3CsynNp08cu3LcrDaycdMaUmmTov2miYQayuFFo1vTmRGV+46C3jYuB6SWKWFhJa1TmI0mNCgT5DyJ0cZl/9qX9Pz42Q0AomFQo2n+uFNy7zy3yhCYEp+hjAaSGubslkea1Jirf7sz5XJ+keHcWbFNo85XmH2n0l4LnO2my/GwiHZOBxp3ng/9DenzFKB6nW2j4ir05+ii6Vw9ugvw/5CFjs/iP+QlXJ2efghLPOAAAA==', '40x33 6b628683bdaf713e4dd1184712dc71a3d73aa42edd01386c01d7a6532e870ce5'],
  ['sans perte', 'UklGRtAAAABXRUJQVlA4TMMAAAAvHoAGEEegKJKk5pKABG/8K0lC8hsvahpJge6hQgMycIUIFNNTEglAVAcc8MNVH0TfBLMA0AhlEUBfBlEklMw0xhFat7w+R+83OFJ5584hqqKyGxzVtu00dJhWATiAREFXkMc87SrIWs9Amu9/H9VARP8nIB/rr0hEhomb+x4BelJ7BIBwch0FoDfiSa7zhAxGax2PR2cb5nkO4OiK1MaZXKQjVxx5zvJxO6Mal8/1/nckN/T/H6P/jOzIS/XHGqKqmgEA', '31x27 1684ffa9533a385ab3eeae41c157143ef8ace5bf155ccabd26d00e265364363e'],
  ['sans perte, une palette', 'UklGRoQAAABXRUJQVlA4THgAAAAvIMAEAB8gECAmtIi1YFhIQMa67ItFhAREM8MaA02e/0BfGjI4qm3bad7nC8ASEnpVg5ROkoeJr4dRxvWkNwUR/Z8A+efQvMheBK/CV2lmxOHLVjMjJ2hUa0+AQVU9BywPe0B1xT67vALrgGUFK8BweDhB88Thtw8=', '33x20 c93902cd44306dcd06ec360fb5c1a48f1d9b6f7a8fbf608c42ac8cfa74b4d14e'],
  ['un seul point', 'UklGRioAAABXRUJQVlA4IB4AAABQAQCdASoBAAEAAUAmJZwABAAAAP78DaPbJ3iAAAA=', '1x1 357b25a519f6244b2653a8f9216d69477efd6288cf702f861b2ab1a5d08249f8'],
];
const dotnet = [process.env.HUMALIS_DOTNET, join(homedir(), '.dotnet/dotnet'), 'dotnet'].find((d) => d && (d === 'dotnet' || existsSync(d)) && spawnSync(d, ['--version']).status === 0);
const dossier = mkdtempSync(join(tmpdir(), 'webp-'));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('les images WebP sans le lecteur de Windows', () => {
  it.skipIf(!dotnet)('se lisent au point près, et une image abîmée est refusée proprement', () => {
    const majeure = spawnSync(dotnet!, ['--version'], { encoding: 'utf8' }).stdout.split('.')[0];
    // La lecture seule : ce qui touche à l'écran demande Windows.
    const lecteur = WEBP_CS.slice(0, WEBP_CS.indexOf("/// <summary>Une image pour l'écran")).replace(/^using System\.Windows[^\n]*\n/gm, '');
    writeFileSync(join(dossier, 'Webp.cs'), lecteur);
    writeFileSync(join(dossier, 'Essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net${majeure}.0</TargetFramework><Nullable>enable</Nullable><UseAppHost>false</UseAppHost></PropertyGroup></Project>`);
    writeFileSync(join(dossier, 'images.txt'), CAS.map(([, b]) => b).join('\n'));
    writeFileSync(join(dossier, 'Programme.cs'), `using System; using System.IO; using System.Security.Cryptography;
foreach (var l in File.ReadAllLines(args[0])) {
  var o = Convert.FromBase64String(l); var (w, h, p) = Humalis.WebpHumalis.Lire(o); Console.WriteLine($"{w}x{h} {Convert.ToHexString(SHA256.HashData(p)).ToLowerInvariant()}");
  for (var i = 12; i < o.Length; i++) { var c = (byte[])o.Clone(); c[i] ^= 0x5a; try { Humalis.WebpHumalis.Lire(c); } catch (InvalidOperationException) { } }
  for (var n = 0; n < o.Length; n += 7) try { Humalis.WebpHumalis.Lire(o[..n]); } catch (InvalidOperationException) { }
}
Console.WriteLine("fini");`);
    const r = spawnSync(dotnet!, ['run', '--project', dossier, '-c', 'Release', '--', join(dossier, 'images.txt')], { encoding: 'utf8', env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1' } });
    expect(r.stdout.trim().split(/\r?\n/), r.stderr).toEqual([...CAS.map(([, , e]) => e), 'fini']);
  }, 120_000);
});
