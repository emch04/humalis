import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { lireIconesSvg } from '../src/icones-svg.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

// « onglet "Messages" en anglais "Inbox" vers "messages" avec icone "message" et badge non_lus » : le nom suit la langue, le nombre suit la donnée.
const SOURCE = [
  'langues : francais, anglais', '', 'variable non_lus = 0 avec partagee', '', 'utiliser icones "./icones.svg"', '',
  'onglets de l\'application avec barre seulement sur les onglets :',
  '    onglet "Accueil" en anglais "Home" vers "accueil" avec icone "foyer" sur ios et android',
  '    onglet "Messages" en anglais "Inbox" vers "messages" avec icone "message" et badge non_lus sur ios et android', '',
  'page "accueil" :', '    titre "Accueil" en anglais "Home"', '    bouton "Un de plus" en anglais "One more"', '    quand l\'utilisateur clique sur "Un de plus" :', '        changer non_lus par non_lus + 1', '',
  'page "messages" :', '    titre "Messages" en anglais "Inbox"', '    lien "Un message" en anglais "A message" vers "message"', '',
  'page "message" :', '    titre "Un message" en anglais "A message"', '',
].join('\n');
const icones = lireIconesSvg(['foyer', 'foyer-plein'].map((n) => `<svg><symbol id="${n}" viewBox="0 0 24 24"><path d="M4 4H20V20H4Z"/></symbol></svg>`).join('\n'));
const compile = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return { ...r.application!, iconesDessinees: icones } as unknown as NonNullable<typeof r.application>;
};
const lire = (fichiers: Map<string, unknown>, fin: string) => String([...fichiers].find(([n]) => n.endsWith(fin))?.[1] ?? '');

describe('un onglet a un nom traduit et un badge', () => {
  const { fichiers } = genererProjetApple(compile(SOURCE), { nom: 'Essai', source: 'a.humalis' });
  it('iPhone : la barre du système lit les deux à chaque changement', () => {
    const app = lire(fichiers, 'EssaiApp.swift');
    expect(app).toMatch(/OngletsLus \{ lus in AnyView\(TabView\(/);
    expect(app).toMatch(/lus\[1\]\.titre/);
    expect(app).toMatch(/\.badge\(lus\[1\]\.badge\)/);
    expect(app).toMatch(/IconeOngletHumalis\.image\(routeur\.onglet == 0 \? "foyer-plein" : "foyer"\)/);
    expect(app).toMatch(/if classe == \.compact \|\| UIDevice\.current\.userInterfaceIdiom == \.phone \{ ongletsCompacts \} else \{ pile \}/);
    expect(lire(fichiers, 'OngletsLus.swift')).toMatch(/OngletLu\(.*Accueil.*nonLus/);
  });
  it('des onglets seulement pour le téléphone n’ajoutent aucun menu au site', () => {
    const site = genererProjetMoteur(compile(SOURCE), { nom: 'e', source: 'a.humalis' });
    expect([...site.values()].join('\n')).not.toMatch(/Inbox.*humalis-menu|OngletsHumalis/);
  });
  it('sur le site aussi, le lien du menu suit la langue', () => {
    const site = genererProjetMoteur(compile(SOURCE.replaceAll(' sur ios et android', '').replace('"foyer"', '"maison"')), { nom: 'e', source: 'a.humalis' });
    expect([...site.values()].join('\n')).toMatch(/Inbox/);
  });
  it('un badge sans valeur est refusé', () => {
    expect(compiler(SOURCE.replace('badge non_lus', 'badge')).diagnostics.map((d) => d.message).join('\n')).toMatch(/« badge » attend ce qu’il montre/);
  });
  it('un badge lit les mêmes choses qu’une page : une variable inconnue est refusée', () => {
    expect(compiler(SOURCE.replace('badge non_lus', 'badge inconnue')).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n')).toMatch(/inconnue/);
  });
  it.skipIf(process.platform !== 'darwin' || spawnSync('xcrun', ['-sdk', 'iphoneos', '--show-sdk-path']).status !== 0)('le Swift produit se vérifie, iPhone et Mac', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-onglets-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of fichiers) {
        if (!nom.endsWith('.swift')) continue;
        const f = join(d, nom); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, String(texte)); sources.push(f);
      }
      for (const [sdk, cible] of [['iphoneos', 'arm64-apple-ios17.0'], ['macosx', 'arm64-apple-macosx14.0']]) {
        const r = spawnSync('xcrun', ['-sdk', sdk!, 'swiftc', '-typecheck', '-swift-version', '6', '-parse-as-library', '-target', cible!, '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 140_000 });
        expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      }
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 300_000);
  describe('Android', () => {
    const produire = (source: string) => genererProjetAndroid(compile(source), { nom: 'Essai', source: 'a.humalis', identifiant: 'cd.essai' } as never);
    const dessinee = produire(SOURCE.replace('page "accueil" :', 'page "accueil" dessinee pour 390 par 844 :').replace('page "messages" :', 'page "messages" dessinee pour 390 par 844 :').replace('page "message" :', 'page "message" dessinee pour 390 par 844 :'));
    const simple = produire(SOURCE.replace('"foyer"', '"maison"'));
    it('une application dessinée : la barre flotte, seulement sur ses onglets et au téléphone', () => {
      expect(dessinee.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const app = lire(dessinee.fichiers as never, 'MainActivity.kt');
      expect(app).toMatch(/val barreVisible = rangOnglet >= 0 && .*screenWidthDp < 700 \|\| it\.smallestScreenWidthDp < 600/);
      expect(app).toMatch(/OngletHumalis\(lus\[0\]\.first, lus\[0\]\.second, "foyer", "foyer-plein", null\)/);
      expect(app).toMatch(/LocalBarreOnglets provides if \(barreVisible\)/);
      expect(app).not.toMatch(/NavigationBar \{/);
    });
    it('la barre est posée droit dans la page : une colonne autour d’elle la remettait en haut de l’écran', () => {
      for (const p of [dessinee, simple]) {
        const lus = lire(p.fichiers as never, 'OngletsLus.kt');
        expect(lus).toMatch(/\n    barre\(listOf\(/);
        expect(lus).not.toMatch(/ColonneHumalis|Column|Box/);
      }
    });
    it('un onglet touché montre sa page, même si celle d’un autre onglet avait été ouverte par-dessus par le menu', () => {
      for (const p of [dessinee, simple]) {
        const app = lire(p.fichiers as never, 'MainActivity.kt');
        expect(app).toMatch(/ouvrirOngletHumalis\(nav, listOf\([^)]*\), /);
        expect(app).toMatch(/fun ouvrirOngletHumalis[\s\S]*restoreState = true \}[\s\S]*nav\.currentDestination\?\.route[\s\S]*popUpTo\(nav\.graph\.id\)/);
      }
    });
    it('les icônes de la barre prennent sa couleur, même quand leur fichier est écrit en noir', () => {
      expect(lire(dessinee.fichiers as never, 'BarreOnglets.kt')).toMatch(/ColorFilter\.tint\(encre, BlendMode\.SrcIn\)[\s\S]{0,200}sienne\.peindre/);
    });
    it('une application simple garde la barre d’Android, avec le badge (« 99+ » au-delà de 99, comme partout)', () => {
      expect(lire(simple.fichiers as never, 'MainActivity.kt')).toContain('badgeHumalis(lus[1].second)?.let { Badge { Text(it) } }');
      expect(lire(simple.fichiers as never, 'Interface.kt')).toMatch(/fun badgeHumalis\(t: String\): String\? \{[^\n]*"99\+"/);
      expect(lire(simple.fichiers as never, 'MainActivity.kt')).toMatch(/OngletsLus\(nav\) \{ lus -> NavigationBar \{[\s\S]*BadgedBox/);
    });
    it.skipIf(manqueCompose())('le Kotlin des deux se compile', () => {
      expect(compilerCompose(dessinee.fichiers as never)).toEqual([]);
      expect(compilerCompose(simple.fichiers as never)).toEqual([]);
    }, 300_000);
  });
});
