import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';
import { construireWeb, playwright, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/** « en base64 de piece », « octets de piece » : le contenu d'un fichier choisi, à mettre dans du JSON ; « piece.mime », son type exact. */
const SOURCE = (adresse = 'https://api.exemple.org') => ['source "api" :', `>adresse "${adresse}"`, '>donnee piece_jointe :', '>>nom : texte', '>>contenu : texte', '>>empreinte : texte', '>route "pieces" :', '>>creer piece_jointe'];
const page = (adresse: string | undefined, ...corps: string[]) => programme(...SOURCE(adresse), 'page "accueil" a l\'adresse "/" :', '>variable piece = rien', '>variable vu = ""', '>titre "A"', '>fichier "Joindre" dans piece', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', ...corps, '>texte "[{vu}]"');

describe('le contenu d’un fichier choisi — la phrase', () => {
  it('se lit en base64 ou en octets, dans un envoi, une variable et un texte', () => {
    expect(erreurs(page(undefined, '>>envoyer requete vers "pieces" de la source "api" avec contenu = en base64 de piece et empreinte = empreinte de (octets de piece)',
      '>>variable o = octets de piece', '>>changer vu par texte de (octets de piece)'))).toEqual([]);
    expect(erreurs(page(undefined, '>>si piece n\'est pas rien :', '>>>changer vu par "data:{piece.mime};base64,{en base64 de piece}"'))).toEqual([]);
  });
  it('se donne aussi à une fonction', () => {
    const source = page(undefined, '>>changer vu par preparer(en base64 de piece)');
    expect(erreurs(`fonction preparer avec contenu :\n    rendre "data:;base64,{contenu}"\n\n${source}`)).toEqual([]);
  });
  it('s’écrit dans une action : ni dans ce que la page affiche, ni dans une condition, ni dans une fonction', () => {
    expect(erreurs(programme('page "a" :', '>variable piece = rien', '>titre "A"', '>fichier "J" dans piece', '>texte en base64 de piece')).join()).toMatch(/lit un fichier : écrivez-le directement dans une action/);
    expect(erreurs(page(undefined, '>>si en base64 de piece est "x" :', '>>>afficher "x"')).join()).toMatch(/lit un fichier/);
    expect(erreurs(page(undefined, '>>changer vu par (en base64 de piece si piece n\'est pas rien sinon "")')).join()).toMatch(/lit un fichier/);
  });
  it('une autre fiche garde son refus', () => {
    expect(erreurs(programme('page "a" :', '>variable f = fiche avec nom "x"', '>variable vu = ""', '>titre "A"', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>changer vu par en base64 de f')).join()).toMatch(/attend un texte ou des octets/);
  });
});

const EVENEMENT = ['>>essayer :', '>>>envoyer requete vers "pieces" de la source "api" avec nom = "x" et contenu = en base64 de piece et empreinte = empreinte de piece', '>>>si piece n\'est pas rien :', '>>>>changer vu par "{piece.mime} {texte de (octets de piece)}"', '>>si erreur :', '>>>changer vu par "raté : {raison}"'];

describe('le contenu d’un fichier choisi — les applications', () => {
  const o = { nom: 'Essai', source: 'a.humalis' } as never;
  const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
  const app = (corps: string[]) => { const c = compiler(page(undefined, ...corps)); expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]); return c.application!; };
  it('le fichier est lu juste avant l’action ; raté, il passe à « si erreur » ou arrête l’événement', () => {
    const seul = ['>>changer vu par en base64 de piece'];
    const swift = (c: string[]) => tout(genererProjetApple(app(c), o).fichiers, '.swift');
    expect(swift(EVENEMENT)).toMatch(/let contenuDuFichier1: OctetsHumalis = try await octetsDuFichierHumalis\(piece\)/);
    expect(swift(seul)).toMatch(/guard let contenuDuFichier1 = await octetsDuFichierOuDire\(piece\) else \{ return \}/);
    const kotlin = (c: string[]) => tout(genererProjetAndroid(app(c), o).fichiers, '.kt');
    expect(kotlin(EVENEMENT)).toMatch(/contenuDuFichier1: Any\? = octetsDuFichierHumalis\(piece\)/);
    expect(kotlin(seul)).toMatch(/contenuDuFichier1: Any\? = octetsDuFichierOuDire\(piece\) \?: return/);
    // Dans « en meme temps », la sortie est une suite d'instructions, pas une fonction oubliée.
    expect(kotlin(['>>en meme temps :', '>>>changer vu par en base64 de piece', '>>>afficher "x"'])).toMatch(/octetsDuFichierOuDire\(piece\) \?: run \{ refuse\d+ = true; return@/);
    // Un gros fichier se lit hors du fil de l'écran.
    expect(kotlin(seul)).toMatch(/suspend fun octetsDuFichierHumalis\(fiche: Any\?\): ByteArray = withContext\(Dispatchers\.IO\)/);
    expect(swift(seul)).toMatch(/func octetsDuFichierHumalis\(_ fichier: FichierChoisi\?\) async throws[\s\S]{0,300}Task\.detached/);
    const cs = (c: string[]) => tout(genererProjetWindows(app(c), o).fichiers, '.cs');
    expect(cs(EVENEMENT)).toMatch(/object\? contenuDuFichier1 = await Fichiers\.Octets\(piece\.Lire\(\)\);/);
    expect(cs(seul)).toMatch(/if \(contenuDuFichier1 is null\) return;/);
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Swift : la lecture, le fichier absent et le fichier trop gros, exécutés', () => {
    const elements = tout(genererProjetApple(app(EVENEMENT), o).fichiers, 'Fichiers.swift');
    const d = mkdtempSync(join(tmpdir(), 'humalis-contenu-swift-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation
enum ErreurHumalis: Error { case refus(String) }
struct OctetsHumalis: Sendable { let donnees: Data; init(_ d: Data) { donnees = d } }
struct FichierChoisi: Sendable { var url: URL }
func raisonDe(_ e: Error) -> String { if case ErreurHumalis.refus(let r) = e { return r }; return "?" }
@MainActor final class Messages { static let commun = Messages(); enum G { case erreur }; func afficher(_ t: String, _ g: G) { print("dit " + t) } }
${/\/\*\* « en base64 de piece[\s\S]*?\n\}\n[\s\S]*?\n\}\n/.exec(elements)![0]}
@MainActor func jouer() async {
    let u = URL(fileURLWithPath: "a.txt"); try! Data("été".utf8).write(to: u)
    print(await octetsDuFichierOuDire(FichierChoisi(url: u))!.donnees.base64EncodedString())
    _ = await octetsDuFichierOuDire(nil)
    _ = await octetsDuFichierOuDire(FichierChoisi(url: URL(fileURLWithPath: "absent")))
    try! Data(count: 26 * 1024 * 1024).write(to: u); _ = await octetsDuFichierOuDire(FichierChoisi(url: u))
}
await jouer()
`);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      expect(spawnSync(join(d, 'essai'), { cwd: d, encoding: 'utf8' }).stdout.trim().split('\n')).toEqual([Buffer.from('été').toString('base64'), "dit Choisissez d'abord un fichier.", "dit Le fichier n'a pas pu être lu.", 'dit Ce fichier est trop gros : 25 Mo au plus.']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});

describe.skipIf(SANS_NAVIGATEUR)('le contenu d’un fichier choisi — dans un navigateur', () => {
  let site: Site, nav: any, api: Server;
  const recus: { nom: string; contenu: string; empreinte: string }[] = [];
  beforeAll(async () => {
    api = createServer((req, res) => {
      const entetes = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
      let corps = ''; req.on('data', (m) => { corps += m; }).on('end', () => { if (req.method === 'POST') recus.push(JSON.parse(corps)); res.writeHead(200, entetes); res.end('{}'); });
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    site = await servir(await construireWeb('contenu-fichier', projetWeb(page(`http://127.0.0.1:${(api.address() as AddressInfo).port}`, ...EVENEMENT))), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); api?.close(); });

  it('part en base64, octet pour octet ; sans fichier, « si erreur » le dit', async () => {
    const p = await (await nav.newContext()).newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url);
    await p.waitForLoadState('networkidle');
    await p.getByRole('button', { name: 'Go' }).click();
    await p.getByText("[raté : Choisissez d'abord un fichier.]").or(p.getByText(/raté.*Choisissez/)).first().waitFor({ timeout: 5000 });
    expect(recus).toEqual([]);
    const octets = Buffer.from('Élève n° 1\u0000\n', 'utf8');
    await p.locator('input[type=file]').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: octets });
    await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Go' }).click();
    await p.getByText(/text\/plain Élève/).waitFor({ timeout: 5000 });
    expect(recus).toHaveLength(1);
    expect(Buffer.from(recus[0]!.contenu, 'base64').equals(octets)).toBe(true);
    expect(recus[0]!.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(fautes).toEqual([]);
  }, 60_000);
});
