import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { partDesWidgets } from '../src/cibles/apple/part-des-widgets.js';
import { pourLaCible } from '../src/ri/plateforme.js';

/** Un widget ne reçoit que le Swift dont il se sert : l'application entière y était recopiée, et pesait double. */
const part = (sources: Record<string, string>, ...depart: string[]) => partDesWidgets(new Map(Object.entries(sources)), depart);

describe('la part d’un widget', () => {
  it('garde ce qui est cité, de proche en proche, et rien d’autre', () => {
    const { fichiers } = part({
      'A.swift': 'import SwiftUI\n\n/** Le total. */\nfunc total() -> Int { moitie() * 2 }\n\nfunc moitie() -> Int { 4 }\n\nfunc inutile() -> Int { 9 }\n',
      'B.swift': 'struct PageAccueil {}\n',
    }, 'let x = total()');
    expect([...fichiers.keys()]).toEqual(['A.swift']);
    expect(fichiers.get('A.swift')).toContain('import SwiftUI');
    expect(fichiers.get('A.swift')).toContain('/** Le total. */\nfunc total()');
    expect(fichiers.get('A.swift')).toContain('func moitie()');
    expect(fichiers.get('A.swift')).not.toContain('inutile');
  });

  it('un nom écrit dans un texte ou un commentaire ne compte pas ; une interpolation compte, même dans un texte brut', () => {
    const sources = { 'A.swift': 'func a() {}\n\nfunc b() {}\n\nfunc c() {}\n\nfunc d() {}\n' };
    const { fichiers } = part(sources, 'let t = "a \\(b()) // a" // a()\n/* a() */\nlet u = #"\\(a()) \\#(c())"#\nlet v = """\n  a()\n  \\(d())\n  """');
    expect(fichiers.get('A.swift')).toBe('func b() {}\n\nfunc c() {}\n\nfunc d() {}\n');
  });

  it('une extension d’un type du système suit ses membres ; celle d’un type de l’application suit ce type', () => {
    const { fichiers } = part({
      'V.swift': 'extension View {\n    func cadre() -> some View { self }\n}\n\nextension View {\n    func autre() -> some View { self }\n}\n',
      'S.swift': 'final class Session {}\n\nextension Session {\n    var nom: String { "" }\n}\n',
      'P.swift': 'struct Prix {}\n\nextension Prix: Codable {}\n',
    }, 'Text(nom).cadre()\nlet p = Prix()');
    expect(fichiers.get('V.swift')).toContain('cadre');
    expect(fichiers.get('V.swift')).not.toContain('autre');
    expect(fichiers.has('S.swift')).toBe(false);
    expect(fichiers.get('P.swift')).toContain('extension Prix: Codable {}');
  });

  it('les gardes « #if » restent équilibrées, et une garde vide s’en va', () => {
    const { fichiers } = part({ 'A.swift': '#if os(iOS)\nfunc a() {}\n#else\nfunc a() {}\n#endif\n#if os(macOS)\nfunc b() {}\n#endif\n' }, 'a()');
    expect(fichiers.get('A.swift')).toBe('#if os(iOS)\nfunc a() {}\n#else\nfunc a() {}\n#endif\n');
  });

  it('un fichier écrit dans un autre style reste entier quand on le cite', () => {
    const code = 'import SwiftUI\nstruct Vue: View\n{\n    var body: some View { Text("x") }\n}\nfunc aide() {}\n';
    expect(part({ 'Natif/Vue.swift': code }, 'Vue()').fichiers.get('Natif/Vue.swift')).toContain('struct Vue: View\n{');
    expect(part({ 'Natif/Vue.swift': code }, 'rien()').fichiers.size).toBe(0);
  });
});

const PROGRAMME = `variable solde = 120 avec partagee
variable secret = "x" avec partagee
fonction double avec n :
    rendre n * 2
fonction jamais avec n :
    rendre n * 3
widget "solde" avec taille petite vers "compte" :
    titre "Solde"
    texte "{double(solde)} €"
    actualiser toutes les 30 minutes
page "accueil" :
    titre "Accueil"
    texte "{jamais(solde)} {secret}"
    lien "Compte" vers "compte"
page "compte" :
    titre "Compte"
`;
const projet = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur'), JSON.stringify(r.diagnostics)).toEqual([]);
  const p = genererProjetApple(pourLaCible(r.application!, 'apple'), { nom: 'Essai', source: 'essai.humalis', equipe: 'EQUIPE1234' });
  expect(p.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return p.fichiers;
};
const swiftDe = (fichiers: Map<string, unknown>, dossier: string) => [...fichiers].filter(([k]) => k.startsWith(`${dossier}/`) && k.endsWith('.swift')) as Array<[string, string]>;

describe('le projet Xcode d’une application à widgets', () => {
  const fichiers = projet(PROGRAMME);
  const widgets = swiftDe(fichiers, 'EssaiWidgets');
  const code = widgets.map(([, c]) => c).join('\n');

  it('l’extension a sa propre part : ni page, ni fonction, ni variable de l’application dont elle ne se sert pas', () => {
    expect(code).toContain('struct VueWidget1: View');
    expect(code).toContain('func double(');
    expect(code).not.toMatch(/PageAccueil|PageCompte|func jamais\(/);
    expect(code).toMatch(/var solde: Double/);
    expect(code).not.toMatch(/var secret\b|secret = lue/);
    expect(code).toContain('GroupeHumalis.oublierSauf(["partage:solde"])');
  });

  it('l’application ne compile plus la vue du widget, et la cible ne reprend plus le dossier de l’application', () => {
    expect(swiftDe(fichiers, 'Essai').some(([, c]) => c.includes('struct VueWidget1'))).toBe(false);
    const pbx = fichiers.get('Essai.xcodeproj/project.pbxproj') as string;
    const cible = pbx.slice(pbx.indexOf('1C0000000000000000000006 /* EssaiWidgets */ = {'));
    const groupes = /fileSystemSynchronizedGroups = \(([^)]*)\)/.exec(cible)![1]!;
    expect(groupes).toContain('/* EssaiWidgets */');
    expect(groupes).not.toContain('/* Essai */');
  });

  it('la version finale retire les noms internes du programme, gardés à part pour lire les plantages ; celle d’essai les garde', () => {
    const pbx = fichiers.get('Essai.xcodeproj/project.pbxproj') as string;
    const reglages = [...pbx.matchAll(/isa = XCBuildConfiguration;\s*buildSettings = \{([\s\S]*?)\n\t\t\t\};\s*name = (Debug|Release);/g)];
    const du = (nom: string) => reglages.find((m) => m[2] === nom && m[1]!.includes('DEBUG_INFORMATION_FORMAT'))![1]!;
    expect(du('Release')).toContain('DEPLOYMENT_POSTPROCESSING = YES;');
    expect(du('Release')).toContain('STRIP_INSTALLED_PRODUCT = YES;');
    expect(du('Release')).toContain('DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym"');
    expect(du('Debug')).not.toContain('DEPLOYMENT_POSTPROCESSING');
  });

  it.runIf(process.platform === 'darwin')('l’extension se compile seule, pour le Mac et pour l’iPhone', () => {
    const dossier = mkdtempSync(path.join(tmpdir(), 'humalis-part-'));
    try {
      const chemins = widgets.map(([k, c]) => { const f = path.join(dossier, k); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, c); return f; });
      for (const [sdk, cible] of [['macosx', 'arm64-apple-macos14.0'], ['iphoneos', 'arm64-apple-ios17.0']] as const) {
        const racine = execFileSync('xcrun', ['--sdk', sdk, '--show-sdk-path'], { encoding: 'utf8' }).trim();
        execFileSync('xcrun', ['swiftc', '-typecheck', '-swift-version', '6', '-sdk', racine, '-target', cible, '-application-extension', '-parse-as-library',
          '-D', 'HUMALIS_WIDGETS', '-D', 'HUMALIS_AUTRE_CIBLE', '-D', 'HUMALIS_SANS_FENETRE', ...chemins], { stdio: 'pipe' });
      }
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 120_000);
});
