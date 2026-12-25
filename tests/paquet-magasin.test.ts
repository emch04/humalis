/** « humalis paquet-magasin » : le paquet complet, et ce qui est refusé, dit simplement. La publication .NET est remplacée ici. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { iconeWindows } from '../src/cibles/windows/icone.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { encoderPngRgba, toile } from '../src/image/png.js';
import { paquetMagasin } from '../src/outils/paquet-magasin.js';
import { programme } from './analyse/aide.js';

const racine = mkdtempSync(join(tmpdir(), 'humalis-magasin-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

let rang = 0;
function projet(version: string | undefined, avecLogo = true, ...lignes: string[]): string {
  const dossier = join(racine, `projet ${++rang}`);
  const source = programme('site :', '>nom "Le café"', ...(version ? [`>version "${version}"`] : []), ...lignes, 'page "accueil" :', '>titre "Bonjour"');
  const icone = iconeWindows('logo.png', encoderPngRgba(toile(256, 256, [10, 20, 30, 255])))!.toString('base64');
  const { fichiers } = genererProjetWindows(compiler(source).application!, { nom: 'boutique', source: 'boutique.humalis', ...(avecLogo ? { icone } : {}) });
  for (const [nom, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, nom)), { recursive: true });
    writeFileSync(join(dossier, nom), octetsAEcrire(contenu));
  }
  return dossier;
}
const IDENTITE = ['--nom', '12345Cafe.Carte', '--editeur', 'CN=0A1B2C3D-0000-1111-2222-333344445555', '--editeur-affiche', 'Café & Cie'];
/** La commande avec une fausse publication : un programme, une DLL, un fichier de débogage. */
function lancer(...arguments_: string[]) {
  const dit: string[] = [], publies: string[] = [];
  const code = paquetMagasin(arguments_, {
    dire: (m) => dit.push(m),
    publier: (_projet, architecture, sortie) => {
      publies.push(architecture);
      mkdirSync(join(sortie, 'Donnees'), { recursive: true });
      writeFileSync(join(sortie, 'Boutique.exe'), `programme ${architecture}`);
      writeFileSync(join(sortie, 'Boutique.pdb'), 'debogage');
      writeFileSync(join(sortie, 'Donnees', 'ventes.csv'), 'a;b');
      return undefined;
    },
  });
  return { code, dit: dit.join('\n'), publies };
}
const noms = (paquet: string) => JSON.parse(spawnSync('python3', ['-I', '-c', 'import sys,json,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({n: z.read(n).decode("latin1") for n in z.namelist()}))', paquet], { encoding: 'utf8' }).stdout) as Record<string, string>;

describe('humalis paquet-magasin', () => {
  it('fait un paquet par processeur, avec le programme, ses fichiers, les images et le manifeste rempli', () => {
    const dossier = projet('2.0.0');
    const r = lancer(dossier, ...IDENTITE, '--architecture', 'x64,arm64');
    expect([r.code, r.publies]).toEqual([0, ['x64', 'arm64']]);
    expect(readdirSync(join(dossier, 'publication')).sort()).toEqual(['Boutique-2.0.0-arm64.msix', 'Boutique-2.0.0-x64.msix']);
    const contenu = noms(join(dossier, 'publication', 'Boutique-2.0.0-arm64.msix'));
    expect(Object.keys(contenu)).toEqual(['Boutique.exe', 'Donnees/ventes.csv', 'images/Square150x150Logo.png', 'images/Square44x44Logo.png', 'images/StoreLogo.png', 'AppxManifest.xml', 'AppxBlockMap.xml', '[Content_Types].xml']);
    expect(contenu['Boutique.exe']).toBe('programme arm64');
    expect(contenu['AppxManifest.xml']).toContain('Name="12345Cafe.Carte" Publisher="CN=0A1B2C3D-0000-1111-2222-333344445555" Version="2.0.0.0" ProcessorArchitecture="arm64"');
    expect(r.dit).toContain('Boutique-2.0.0-arm64.msix');
  });
  it('sans --architecture : les PC ordinaires', () => {
    expect(lancer(projet('1.0.0'), ...IDENTITE).publies).toEqual(['x64']);
  });
  it('ce qui reste d’une publication d’avant n’entre pas dans le paquet', () => {
    const dossier = projet('1.0.0');
    mkdirSync(join(dossier, 'publication', 'magasin-x64'), { recursive: true });
    writeFileSync(join(dossier, 'publication', 'magasin-x64', 'ancien.dll'), 'vieux');
    lancer(dossier, ...IDENTITE);
    expect(Object.keys(noms(join(dossier, 'publication', 'Boutique-1.0.0-x64.msix')))).not.toContain('ancien.dll');
  });
  it('les valeurs qui manquent sont dites ensemble, avec l’endroit où les trouver', () => {
    const r = lancer(projet('1.0.0'), '--nom', '12345Cafe.Carte');
    expect(r.code).toBe(2);
    expect(r.dit).toContain('--editeur');
    expect(r.dit).toContain('--editeur-affiche');
    expect(r.dit).not.toContain('--nom ');
    expect(r.dit).toContain('identité');
    expect(r.publies).toEqual([]);
  });
  const avec = (cle: string, valeur: string) => IDENTITE.map((v, i) => (IDENTITE[i - 1] === cle ? valeur : v));
  it.each([
    [avec('--nom', 'Le café'), 'lettres sans accent'],
    [avec('--nom', 'ab'), 'de 3 à 50'],
    [avec('--editeur', 'Cafe'), 'CN='],
    [avec('--editeur', 'CN=a"b'), 'CN='],
    [avec('--editeur-affiche', '  '), '--editeur-affiche'],
    [[...IDENTITE, '--architecture', 'x86'], 'x64 ou arm64'],
    [[...IDENTITE, '--architecture', 'x64,x64'], 'deux fois'],
    [[...IDENTITE, '--signer'], '« --signer »'],
    [[...IDENTITE, 'autre'], '« autre »'],
    [['--nom'], '--nom'],
  ])('refuse %j', (arguments_, attendu) => {
    const r = lancer(projet('1.0.0'), ...arguments_);
    expect([r.code, r.publies]).toEqual([2, []]);
    expect(r.dit).toContain(attendu);
  });
  it.each([
    [() => projet(undefined), 'version "1.0.0"'],
    [() => projet('0.9.0'), 'ne peut pas commencer par 0'],
    [() => projet('1.70000.0'), '65535'],
    [() => projet('1.0.0', false), 'logo "./logo.png"'],
    [() => join(racine, 'nulle-part'), 'humalis compile'],
    [() => racine, 'humalis compile'],
    [() => { const d = projet('1.0.0'); rmSync(join(d, 'magasin'), { recursive: true }); return d; }, 'recompilez'],
  ])('refuse un projet qui n’est pas prêt (%#)', (faire, attendu) => {
    const r = lancer(faire(), ...IDENTITE);
    expect([r.code, r.publies]).toEqual([1, []]);
    expect(r.dit).toContain(attendu);
  });
  it('sans projet, dit comment s’en servir', () => {
    expect(lancer(...IDENTITE)).toMatchObject({ code: 2, dit: expect.stringContaining('humalis paquet-magasin <projet Windows>') });
  });
  it('une publication en échec ne laisse pas de paquet', () => {
    const dossier = projet('1.0.0');
    const dit: string[] = [];
    expect(paquetMagasin([dossier, ...IDENTITE], { dire: (m) => dit.push(m), publier: () => 'la publication a échoué' })).toBe(1);
    expect(dit.join('\n')).toContain('la publication a échoué');
    expect(existsSync(join(dossier, 'publication', 'Boutique-1.0.0-x64.msix'))).toBe(false);
  });
  it('la commande est dans l’aide et la ligne de commande la connaît', () => {
    const cli = readFileSync(new URL('../src/cli.ts', import.meta.url), 'utf8');
    expect(cli).toContain('humalis paquet-magasin <projet Windows> --nom <nom> --editeur "CN=…" --editeur-affiche <nom>');
    expect(cli).toContain("if (commande === 'paquet-magasin')");
  });
});
