import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { guidStable } from '../src/cibles/windows/installateur.js';
import { programme } from './analyse/aide.js';

// « hors ligne » dans le bloc site (un service worker, le site s'installe), publier.sh (IPA, PKG), publier.ps1 (MSI
// signé), et le survol sur Android. Les essais en vrai (Chromium sans réseau, productbuild, Gradle) sont dans le
// journal du 30 novembre 2026 ; ici, ce qui est produit.

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};

const SITE = programme('site :', '>nom "Le Comptoir"', '>hors ligne', '', 'page "accueil" :', '>titre "Bienvenue"', '>lien "Menu" vers "menu"', '', 'page "menu" :', '>titre "La carte"');

describe('« hors ligne » dans le bloc site', () => {
  it('statique : le service worker, son inscription et un manifeste qui s’installe', () => {
    const fichiers = genererProjetStatique(application(SITE), { nom: 'comptoir', source: 'comptoir.humalis' });
    expect(fichiers.get('index.html')).toContain('<script src="hors-ligne-inscription.js" defer></script>');
    expect(fichiers.get('index.html')).toContain('<link rel="manifest" href="manifest.webmanifest" />');
    expect(JSON.parse(fichiers.get('manifest.webmanifest')!)).toMatchObject({ name: 'Le Comptoir', display: 'standalone', start_url: './' });
    const travailleur = fichiers.get('hors-ligne.js')!;
    expect(travailleur).toContain('const PAGES = ["","menu.html"];');
    expect(travailleur).toMatch(/const CACHE = 'humalis-hors-ligne-[a-z0-9]+';/);
    // Les données du serveur ne sont jamais gardées.
    expect(travailleur).toContain('const IGNORES = /^\\/(api|auth|');
  });

  it('web : les mêmes fichiers dans public/, et la version change avec le site', () => {
    const avant = genererProjetMoteur(application(SITE), { nom: 'comptoir', source: 'comptoir.humalis' });
    expect(avant.get('public/hors-ligne.js')).toContain('const PAGES = ["","menu/"];');
    const apres = genererProjetMoteur(application(SITE.replace('La carte', 'La nouvelle carte')), { nom: 'comptoir', source: 'comptoir.humalis' });
    const version = (f: Map<string, string>) => /humalis-hors-ligne-([a-z0-9]+)/.exec(f.get('public/hors-ligne.js')!)![1];
    expect(version(apres)).not.toBe(version(avant));
  });

  it('sans « hors ligne », rien de tout cela', () => {
    const fichiers = genererProjetStatique(application(SITE.replace('    hors ligne\n', '')), { nom: 'comptoir', source: 'comptoir.humalis' });
    expect(fichiers.has('hors-ligne.js')).toBe(false);
    expect(fichiers.get('index.html')).not.toContain('hors-ligne');
  });

  it('« hors » sans « ligne », ou deux fois : une erreur claire', () => {
    const messages = (source: string) => compiler(source).diagnostics.map((d) => d.message).join('\n');
    expect(messages(SITE.replace('hors ligne', 'hors reseau'))).toContain('« hors » est suivi de « ligne »');
    expect(messages(SITE.replace('    hors ligne\n', '    hors ligne\n    hors ligne\n'))).toContain('« hors ligne » est déjà donné dans le bloc « site »');
  });
});

describe('publier les applications', () => {
  const PAGE = programme('page "accueil" :', '>titre "A"');

  it('Apple : publier.sh fait l’IPA, l’envoi et le PKG ; la version et les clés viennent de l’environnement', () => {
    const { fichiers } = genererProjetApple(application(PAGE), { nom: 'boutique', source: 'boutique.humalis', equipe: 'ABCDE12345' });
    const script = fichiers.get('publier.sh')!;
    expect(script).toContain('sh publier.sh ipa');
    expect(script).toContain('productbuild --component "$application" /Applications');
    expect(script).toContain('xcrun notarytool submit');
    expect(script).toContain('MARKETING_VERSION=$HUMALIS_VERSION');
    expect(fichiers.get('publier/ipa.plist')).toContain('<string>app-store-connect</string>');
    expect(fichiers.get('publier/ipa.plist')).toContain('<string>ABCDE12345</string>');
    expect(fichiers.get('publier/envoyer.plist')).toContain('<string>upload</string>');
    expect(fichiers.get('publier/mac.plist')).toContain('<string>developer-id</string>');
    expect(fichiers.get('LISEZMOI.md')).toContain('sh publier.sh pkg');
  });

  it('Windows : un installateur WiX, au même UpgradeCode d’une compilation à l’autre, et publier.ps1 qui signe', () => {
    const { fichiers } = genererProjetWindows(application(PAGE), { nom: 'boutique', source: 'boutique.humalis', identifiant: 'dev.exemple.boutique' });
    const wxs = fichiers.get('installateur/Application.wxs')!;
    expect(wxs).toContain(`UpgradeCode="${guidStable('humalis:dev.exemple.boutique')}"`);
    expect(guidStable('humalis:dev.exemple.boutique')).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
    expect(guidStable('humalis:dev.exemple.boutique')).not.toBe(guidStable('humalis:dev.exemple.autre'));
    expect(wxs).toContain('<MajorUpgrade');
    expect(JSON.parse(fichiers.get('.config/dotnet-tools.json')!).tools.wix.version).toMatch(/^\d+\.\d+\.\d+$/);
    const ps1 = fichiers.get('publier.ps1')!;
    // La marque UTF-8 : Windows PowerShell 5.1 lit sinon le script en ANSI (vu dans la VM le 30 novembre 2026).
    expect(ps1.charCodeAt(0)).toBe(0xfeff);
    expect(ps1).toContain('dotnet wix build installateur\\Application.wxs');
    expect(ps1).toContain("$arguments = @('sign', '/fd', 'SHA256', '/f', $env:HUMALIS_WINDOWS_CERTIFICAT)");
    expect(fichiers.get('LISEZMOI.md')).toContain('.\\publier.ps1 -Version 1.2.0');
  });

  it('Android : le survol écoute la souris, le pavé tactile ou le stylet', () => {
    const app = application(programme('page "accueil" :', '>titre "A"', '>variable vus = 0', '>bouton "B"', '>quand l\'utilisateur survole "B" :', '>>changer vus par vus + 1', '>quand l\'utilisateur clique sur "B" :', '>>changer vus par vus + 1'));
    const projet = genererProjetAndroid(app, { nom: 'a', source: 'a.humalis' });
    const code = [...projet.fichiers.values()].join('\n');
    expect(code).toMatch(/Box\(Modifier\.survolHumalis \{ portee\.launch \{ quandSurvole\w*\(\) \} \}\) \{/);
    expect(code).toContain('fun Modifier.survolHumalis(action: () -> Unit): Modifier');
    expect(projet.diagnostics.map((d) => d.message).join('\n')).not.toContain('n\'a pas lieu sur Android');
  });
});

describe('le manifeste d’un site qui s’installe (défauts trouvés le 1er décembre)', () => {
  const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
  const source = programme('theme :', '>couleur marque "#4b42d6"', '>couleur fond clair "#F4F6F8" sombre "#0A0C0F"', '', 'site :', '>nom "Le Comptoir"', '>description "Une cuisine de saison."', '>logo "logo.svg"', '>hors ligne', '', 'page "accueil" :', '>titre "Bienvenue"');

  it('une icône SVG vaut pour toutes les tailles, et les couleurs viennent du thème', () => {
    const fichiers = genererProjetStatique(application(source), { nom: 'comptoir', source: 'comptoir.humalis', images: new Map([['logo.svg', svg]]) });
    const manifeste = JSON.parse(fichiers.get('manifest.webmanifest')!);
    expect(manifeste.icons[0]).toMatchObject({ src: 'logo.svg', type: 'image/svg+xml', sizes: 'any' });
    expect(manifeste).toMatchObject({ name: 'Le Comptoir', short_name: 'Le Comptoir', description: 'Une cuisine de saison.', theme_color: '#4b42d6', background_color: '#f4f6f8' });
  });

  it('la cible web écrit aussi le manifeste d’un site hors ligne sans logo', () => {
    const fichiers = genererProjetWeb(application(SITE), { nom: 'comptoir', source: 'comptoir.humalis', adresse: 'https://exemple.fr' });
    expect(fichiers.has('public/manifest.webmanifest')).toBe(true);
  });
});
