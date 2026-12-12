/**
 * Revue 4.1.0 — « objets dans … avec le modele "…" » dans une application native :
 * - l'empreinte du modèle se lisait dans un `humalis.modeles.json` posé à côté du modèle, dans un dossier modifiable : qui
 *   remplaçait le modèle remplaçait aussi son empreinte ;
 * - ni ce fichier ni le modèle n'étaient dans l'application : la phrase y échouait toujours.
 * Le modèle est maintenant vérifié à la compilation et emporté ; son empreinte et ses étiquettes sont dans le code.
 */
import { createHash } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { nomModeleVision, preparerModelesVision } from '../../src/cibles/commun/modeles-vision.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { compiler } from '../../src/compilateur.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { OUTILS_JVM, RAISON_JVM, lignes } from './aide-android-ia.js';
import { construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './aide-windows-ia.js';

const CHEMIN = 'modeles/chats [été].onnx';
const MODELE = Buffer.from('un modèle ONNX pour l’essai');
const SHA = createHash('sha256').update(MODELE).digest('hex');
const SOURCE = `page "photo" :
    titre "Photo"
    variable photo = rien
    variable vus = []
    fichier "Photo" dans photo accepte images
    bouton "Chercher"
    quand l'utilisateur clique sur "Chercher" :
        changer vus par objets dans photo avec le modele "${CHEMIN}"
`;
const application = () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};
const table = (adresse = 'https://exemple.fr/m.onnx', sha256 = SHA, reste = {}) => ({ [CHEMIN]: { adresse, sha256, etiquettes: ['chat « noir »', 'chien ${x} #{1+1}'], ...reste } });

const racine = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-r410-modeles-vision-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe('Revue 4.1.0 — les modèles de la vision, pris à la compilation', () => {
  let serveur: Server;
  let base = '';
  let demandes = 0;
  beforeAll(async () => {
    serveur = createServer((req, res) => { demandes++; res.end(req.url === '/vrai.onnx' ? MODELE : req.url === '/gros.onnx' ? Buffer.alloc(3 * 1024 * 1024) : 'un autre fichier'); });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((ok) => serveur.close(() => ok())));

  /** curl tourne dans ce processus, qui tient aussi le serveur : la préparation se lance à part. */
  const preparer = async (t: object, options: object) => {
    const script = join(racine, `preparer-${demandes}-${Math.random().toString(36).slice(2)}.mjs`);
    writeFileSync(script, `import { preparerModelesVision } from ${JSON.stringify(new URL('../../dist/cibles/commun/modeles-vision.js', import.meta.url).href)};
import { compiler } from ${JSON.stringify(new URL('../../dist/compilateur.js', import.meta.url).href)};
const dits = [];
try {
  const m = preparerModelesVision(compiler(${JSON.stringify(SOURCE)}).application, ${JSON.stringify(t)}, { ...${JSON.stringify(options)}, dire: (x) => dits.push(x) });
  console.log(JSON.stringify({ noms: [...m.keys()], tailles: [...m.values()].map((b) => b.length), dits }));
} catch (e) { console.log(JSON.stringify({ erreur: e.message, dits })); }
`);
    const { stdout } = await promisify(execFile)(process.execPath, [script], { env: { ...process.env, HUMALIS_HORS_LIGNE: '' } });
    return JSON.parse(stdout) as { noms?: string[]; tailles?: number[]; erreur?: string; dits: string[] };
  };

  it('télécharge une fois, vérifie, garde ; un fichier faux, trop gros ou hors ligne est refusé', async () => {
    const cache = join(racine, 'cache');
    const dossier = join(racine, 'programme');
    mkdirSync(join(dossier, 'modeles'), { recursive: true });
    expect(await preparer(table(`${base}/vrai.onnx`), { dossier, cache })).toMatchObject({ noms: [nomModeleVision(SHA)], tailles: [MODELE.length] });
    const avant = demandes;
    expect(await preparer(table(`${base}/vrai.onnx`), { dossier, cache })).toMatchObject({ noms: [nomModeleVision(SHA)], dits: [] });
    expect(demandes).toBe(avant);
    // Abîmé dans le cache : il est repris.
    writeFileSync(join(cache, nomModeleVision(SHA)), 'abîmé');
    expect((await preparer(table(`${base}/vrai.onnx`), { dossier, cache })).tailles).toEqual([MODELE.length]);
    expect(demandes).toBe(avant + 1);

    const vide = join(racine, 'cache-vide');
    expect((await preparer(table(`${base}/faux.onnx`), { dossier, cache: vide })).erreur).toMatch(/n'a pas l'empreinte sha256/);
    expect((await preparer(table(`${base}/gros.onnx`, SHA, { tailleMaxMo: 1 }), { dossier, cache: vide })).erreur).toMatch(/n'a pas pu être téléchargé.*1 Mo au plus/);
    expect((await preparer(table(`${base}/vrai.onnx`), { dossier, cache: vide, horsLigne: true })).erreur).toMatch(/mode hors ligne/);
    expect(readdirSync(vide)).toEqual([]);

    // Le modèle posé à côté du programme suffit, même hors ligne ; avec une autre empreinte, il ne compte pas.
    writeFileSync(join(dossier, CHEMIN), MODELE);
    expect(await preparer(table(), { dossier, cache: vide, horsLigne: true })).toMatchObject({ noms: [nomModeleVision(SHA)] });
    writeFileSync(join(dossier, CHEMIN), 'remplacé');
    expect((await preparer(table(), { dossier, cache: vide, horsLigne: true })).erreur).toMatch(/mode hors ligne/);
  }, 60_000);

  it('un modèle non déclaré est dit, sans rien télécharger', () => {
    const dits: string[] = [];
    expect(preparerModelesVision(application(), undefined, { dossier: racine, dire: (m) => dits.push(m) }).size).toBe(0);
    expect(dits).toEqual([expect.stringContaining(`« ${CHEMIN} » n'est pas déclaré`)]);
  });

  it('le modèle, son empreinte et ses étiquettes sont dans les trois projets', () => {
    const options = { nom: 'photo', source: 'photo.humalis', modelesIa: table(), modelesVision: new Map([[nomModeleVision(SHA), MODELE]]) };
    const apple = genererProjetApple(application(), options).fichiers;
    const android = genererProjetAndroid(application(), options).fichiers;
    const windows = genererProjetWindows(pourLaCible(application(), 'windows'), options).fichiers;
    const fin = (f: ReadonlyMap<string, unknown>, nom: string) => [...f.entries()].find(([k]) => k.endsWith(nom))?.[1];
    for (const f of [apple, android, windows]) expect(fin(f, nomModeleVision(SHA))).toBeDefined();
    // Le dossier de l'application est synchronisé par Xcode : ce qui s'y trouve part dans le paquet.
    expect([...apple.keys()].find((k) => k.endsWith(nomModeleVision(SHA)))).toBe(`Photo/Ressources/${nomModeleVision(SHA)}`);
    expect(fin(windows, '.csproj')).toContain('<EmbeddedResource Include="Modeles\\*.onnx" LogicalName="humalis.%(Filename)" />');
    for (const [f, nom] of [[apple, '/Vision.swift'], [android, '/Vision.kt'], [windows, '/Vision.cs']] as const) {
      const code = fin(f, nom) as string;
      expect(code).toContain(SHA);
      expect(code).not.toMatch(/(readText|Data\(contentsOf|ReadAllText)[^\n]*modeles\.json/);
    }
    // Rien n'est ajouté à une application qui ne cherche pas d'objets.
    expect([...genererProjetWindows(pourLaCible(compiler('page "a" :\n    titre "A"\n').application!, 'windows'), { nom: 'a', source: 'a.humalis' }).fichiers.keys()].some((k) => k.startsWith('Modeles/'))).toBe(false);
  });

  it.skipIf(!DOTNET_PRET)('Windows : le modèle emporté est lu ; un modèle et un humalis.modeles.json posés dans le dossier ne comptent pas', async () => {
    const dossier = dossierEssai('modeles-vision-cs');
    try {
      const projet = genererProjetWindows(pourLaCible(application(), 'windows'), { nom: 'photo', source: 'photo.humalis', modelesIa: table() }).fichiers;
      const ailleurs = join(dossier, 'ailleurs', 'modeles');
      mkdirSync(ailleurs, { recursive: true });
      const piege = Buffer.from('un modèle piégé');
      const manifeste = JSON.stringify({ 'modeles/piege.onnx': { sha256: createHash('sha256').update(piege).digest('hex') } });
      writeFileSync(join(ailleurs, 'piege.onnx'), piege);
      writeFileSync(join(ailleurs, '..', 'humalis.modeles.json'), manifeste);
      const sources = {
        'Valeurs.cs': projet.get('Humalis/Valeurs.cs') as string,
        'Langues.cs': 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n',
        'Vision.cs': projet.get('Humalis/Vision.cs') as string,
        'Program.cs': `using System;
using System.Reflection;
using Humalis;
static string Objets(string modele)
{
    try { V.VisionObjets(new byte[] { 137, 80, 78, 71 }, modele); return "OK"; }
    catch (DllNotFoundException) { return "NATIF"; }
    catch (Exception e) { return "REFUS:" + e.Message; }
}
static string Contenu(string modele, string sha) =>
    System.Text.Encoding.UTF8.GetString((byte[])typeof(V).GetMethod("ContenuDuModeleVision", BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, new object[] { modele, sha })!);
Console.WriteLine("piege=" + Objets("modeles/piege.onnx"));
Console.WriteLine("declare=" + Objets(${JSON.stringify(CHEMIN)}));
Console.WriteLine("contenu=" + Contenu(${JSON.stringify(CHEMIN)}, "${SHA}"));
`,
      };
      mkdirSync(join(dossier, 'Modeles'), { recursive: true });
      writeFileSync(join(dossier, 'Modeles', nomModeleVision(SHA)), MODELE);
      writeFileSync(join(dossier, 'Directory.Build.targets'), '<Project><ItemGroup><EmbeddedResource Include="Modeles/*.onnx" LogicalName="humalis.%(Filename)" /></ItemGroup></Project>\n');
      const dll = construireCs(dossier, sources);
      const r = await lancerCs(dll, [], join(dossier, 'ailleurs'));
      expect(r).toEqual({ piege: "REFUS:le modèle « modeles/piege.onnx » n'est pas déclaré avec son empreinte sha256 dans humalis.modeles.json.", declare: 'NATIF', contenu: MODELE.toString('utf8') });
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);

  it.skipIf(RAISON_JVM !== undefined)(`Android : le modèle emporté est lu ; un modèle et un humalis.modeles.json posés dans files/ ne comptent pas${RAISON_JVM ? ' (sauté : ' + RAISON_JVM + ')' : ''}`, () => {
    if ('raison' in OUTILS_JVM) return;
    const projet = genererProjetAndroid(application(), { nom: 'photo', source: 'photo.humalis', modelesIa: table() }).fichiers;
    const lire = (nom: string) => [...projet.entries()].find(([k]) => k.endsWith('/' + nom))![1] as string;
    const paquet = /^package (.+)$/m.exec(lire('Vision.kt'))![1]!;
    const dossier = join(racine, 'kt');
    for (const d of ['files/modeles', 'assets', 'cache']) mkdirSync(join(dossier, d), { recursive: true });
    const piege = Buffer.from('un modèle piégé');
    writeFileSync(join(dossier, 'files/modeles/piege.onnx'), piege);
    writeFileSync(join(dossier, 'files/humalis.modeles.json'), JSON.stringify({ 'modeles/piege.onnx': { sha256: createHash('sha256').update(piege).digest('hex') } }));
    writeFileSync(join(dossier, 'assets', nomModeleVision(SHA)), MODELE);
    writeFileSync(join(dossier, 'StubsAndroid.kt'), 'package android.net\nclass Uri { companion object { @JvmStatic fun parse(s: String) = Uri() } }\n');
    for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(nom));
    // Le pont natif est remplacé : il rend ce que l'application lui donne.
    const pont = /private external fun nativeObjets\(([^)]*)\): String/.exec(lire('Vision.kt'))![1]!;
    const noms = pont.split(',').map((x) => x.split(':')[0]!.trim());
    writeFileSync(join(dossier, 'Vision.kt'), lire('Vision.kt')
      .replace(/private external fun nativeObjets\([^)]*\): String/, `private fun nativeObjets(${pont}): String { println("recu=" + String(${noms[1]}) + "|" + ${noms[2]} + "|" + ${noms[3]}.replace("\\n", "~")); return "[]" }`)
      .replace(/(private fun exigerBibliotheque\(\)) \{/, '$1 { if (true) return'));
    writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
import java.io.File
class Resolveur { fun openInputStream(u: android.net.Uri): java.io.InputStream? = null }
class Actifs(private val d: File) { fun open(n: String): java.io.InputStream = File(d, n).inputStream() }
class Contexte(r: File) { val filesDir = File(r, "files"); val cacheDir = File(r, "cache"); val assets = Actifs(File(r, "assets")); val contentResolver = Resolveur() }
object Appli { lateinit var contexte: Contexte }
fun essayer(m: String) = try { VisionHumalis.objets(ByteArray(4), m).size.toString() } catch (e: Throwable) { "REFUS:" + e.message }
fun main(args: Array<String>) {
    Appli.contexte = Contexte(File(args[0]))
    println("piege=" + essayer("modeles/piege.onnx"))
    println("declare=" + essayer(${JSON.stringify(CHEMIN)}))
}
`);
    const comp = spawnSync(OUTILS_JVM.commande, [...OUTILS_JVM.options, '-cp', OUTILS_JVM.dependances.join(delimiter), '-d', 'essai.jar', 'StubsAndroid.kt', 'Valeurs.kt', 'Formats.kt', 'Vision.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 240_000 });
    expect(comp.status, comp.stderr).toBe(0);
    const p = spawnSync(OUTILS_JVM.java, ['-cp', ['essai.jar', ...OUTILS_JVM.dependances].join(delimiter), `${paquet}.EssaiKt`, dossier], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
    expect(p.status, p.stderr).toBe(0);
    expect(lignes(p.stdout)).toEqual({
      piege: "REFUS:le modèle « modeles/piege.onnx » n'est pas déclaré avec son empreinte sha256 dans humalis.modeles.json.",
      recu: `${MODELE.toString('utf8')}|${SHA}|chat « noir »~chien \${x} #{1+1}`,
      declare: '0',
    });
  }, 240_000);
});

