/** Le Microsoft Store : ce que la compilation prépare (magasin/), et ce que l'application fait autrement une fois empaquetée. */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { iconeWindows } from '../src/cibles/windows/icone.js';
import { remplirManifeste } from '../src/cibles/windows/magasin.js';
import { BINAIRE } from '../src/cibles/binaire.js';
import { decoderPngRgba, encoderPngRgba, toile } from '../src/image/png.js';
import { dimensionsImage } from '../src/image/entete.js';
import { programme } from './analyse/aide.js';

const LOGO = iconeWindows('logo.png', encoderPngRgba(toile(512, 512, [200, 30, 30, 255])))!.toString('base64');
const produire = (source: string, options: Record<string, unknown> = {}) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'boutique', source: 'boutique.humalis', identifiant: 'dev.exemple.boutique', icone: LOGO, ...options });
  return { fichiers, diagnostics, manifeste: fichiers.get('magasin/AppxManifest.xml')! };
};
const SITE = 'site :\n    nom "Le café & Cie"\n    description "La carte du café"\n    version "2.0.0"';
const simple = programme(SITE, 'page "accueil" :', '>titre "Bonjour"');
const formes = programme(
  SITE,
  'raccourcis de l\'icone :', '>raccourci "Accueil" vers "accueil"',
  'quand on ouvre un fichier ".csv" ou ".pdf" :', '>afficher "Fichier {fichier.nom}"',
  'lancer au demarrage de l\'ordinateur avec discret',
  'menu clic droit "Envoyer" pour les fichiers ".jpg" et ".csv" :', '>afficher "Reçu {fichier.nom}"',
  'quand l\'utilisateur touche "Accepter" dans une notification :', '>afficher "Accepté"',
  'variable vus = 0 avec partagee',
  'page "accueil" :', '>titre "Bonjour"', '>en arriere plan :', '>>changer vus par vus + 1',
);
const plat = (t: string) => t.replace(/\s+/g, ' ');

describe('le manifeste du Microsoft Store', () => {
  it('l’identité reste à remplir, la version prend un quatrième nombre à zéro', () => {
    const m = produire(simple).manifeste;
    expect(plat(m)).toContain('<Identity Name="@NOM@" Publisher="@EDITEUR@" Version="2.0.0.0" ProcessorArchitecture="@PROCESSEUR@" />');
    expect(m).toContain('<PublisherDisplayName>@EDITEUR_AFFICHE@</PublisherDisplayName>');
    expect(m).toContain('<DisplayName>Le café &amp; Cie</DisplayName>');
    expect(m).toContain('Description="La carte du café"');
  });
  it('sans version, elle reste à remplir elle aussi', () => {
    expect(produire(programme('page "accueil" :', '>titre "Bonjour"')).manifeste).toContain('Version="@VERSION@"');
  });
  it('une application ordinaire, pour Windows 10 1809 et plus, sans extension', () => {
    const m = produire(simple).manifeste;
    expect(m).toContain('<TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0"');
    expect(plat(m)).toContain('<Application Id="App" Executable="Boutique.exe" EntryPoint="Windows.FullTrustApplication">');
    expect(m).toContain('<rescap:Capability Name="runFullTrust" />');
    expect(m).toContain('<Resource Language="fr" />');
    expect(m).not.toMatch(/<Extensions>|DeviceCapability/);
  });
  it('les langues de l’application', () => {
    const m = produire(programme(SITE, 'langues :', '>francais', '>anglais', 'page "accueil" :', '>titre "Bonjour" en anglais "Hello"')).manifeste;
    expect([...m.matchAll(/<Resource Language="([^"]+)"/g)].map((x) => x[1])).toEqual(['fr', 'en']);
  });
  it('le micro et la caméra seulement si l’application s’en sert', () => {
    const avec = (action: string) => produire(programme(SITE, 'page "accueil" :', '>variable memo = rien', '>bouton "Enregistrer"', '>quand l\'utilisateur clique sur "Enregistrer" :', `>>${action}`)).manifeste;
    expect([...avec('enregistrer audio dans memo').matchAll(/<DeviceCapability Name="([^"]+)"/g)].map((x) => x[1])).toEqual(['microphone']);
    expect([...avec('enregistrer video dans memo').matchAll(/<DeviceCapability Name="([^"]+)"/g)].map((x) => x[1])).toEqual(['microphone', 'webcam']);
  });
  it('les formes : démarrage, protocole des notifications, fichiers, clic droit et alias', () => {
    const m = plat(produire(formes).manifeste);
    expect(m).toContain('<desktop:Extension Category="windows.startupTask" Executable="Boutique.exe" EntryPoint="Windows.FullTrustApplication" uap10:Parameters="--demarrage"> <desktop:StartupTask TaskId="Demarrage" Enabled="true" DisplayName="Le café &amp; Cie" />');
    expect(m).toContain('<uap3:Protocol Name="dev.exemple.boutique" Parameters="&quot;%1&quot;" />');
    expect(m).toContain('<desktop:ExecutionAlias Alias="dev.exemple.boutique.exe" />');
    // Une extension n'est déclarée qu'une fois : « .csv » s'ouvre et a la commande du clic droit.
    expect([...m.matchAll(/<uap:FileType>([^<]+)</g)].map((x) => x[1]).sort()).toEqual(['.csv', '.jpg', '.pdf']);
    const verbe = '<uap2:SupportedVerbs> <uap3:Verb Id="menu1" MultiSelectModel="Document" Parameters="--menu 1 &quot;%1&quot;">Envoyer</uap3:Verb> </uap2:SupportedVerbs>';
    const ouvrir = 'MultiSelectModel="Document" Parameters="--fichier &quot;%1&quot;"';
    expect(m).toContain(`<uap3:FileTypeAssociation Name="fichiers1" ${ouvrir}> <uap:SupportedFileTypes> <uap:FileType>.csv</uap:FileType> </uap:SupportedFileTypes> ${verbe}`);
    expect(m).toContain(`<uap3:FileTypeAssociation Name="fichiers2" ${ouvrir}> <uap:SupportedFileTypes> <uap:FileType>.pdf</uap:FileType> </uap:SupportedFileTypes> </uap3:FileTypeAssociation>`);
    // « .jpg » n'a que la commande : « Ouvrir avec » la fait aussi.
    expect(m).toContain(`<uap3:FileTypeAssociation Name="fichiers3" MultiSelectModel="Document" Parameters="--menu 1 &quot;%1&quot;"> <uap:SupportedFileTypes> <uap:FileType>.jpg</uap:FileType> </uap:SupportedFileTypes> ${verbe}`);
  });
  it('un identifiant long est coupé à la longueur que Windows admet, comme dans l’application', () => {
    const long = 'dev.exemple.une-application-au-nom-vraiment-tres-long';
    const { manifeste, fichiers } = produire(formes, { identifiant: long });
    expect(manifeste).toContain(`<uap3:Protocol Name="${long.slice(0, 39)}"`);
    expect(fichiers.get('Humalis/Formes.cs')).toContain('Paquet.Present && entier.Length > 39 ? entier[..39] : entier');
  });
  it('les valeurs du compte se posent telles quelles, échappées', () => {
    const m = remplirManifeste(produire(simple).manifeste, { nom: '12345Cafe.Carte', editeur: 'CN=0A1B-22', editeurAffiche: 'Café "&" Cie', processeur: 'arm64' });
    expect(plat(m)).toContain('<Identity Name="12345Cafe.Carte" Publisher="CN=0A1B-22" Version="2.0.0.0" ProcessorArchitecture="arm64" />');
    expect(m).toContain('<PublisherDisplayName>Café &quot;&amp;&quot; Cie</PublisherDisplayName>');
    expect(m).not.toContain('@');
  });
});

it('le LISEZMOI du projet dit comment faire le paquet, et réclame la version qui manque', () => {
  const avec = produire(simple).fichiers.get('LISEZMOI.md')!, sans = produire(programme('page "accueil" :', '>titre "Bonjour"')).fichiers.get('LISEZMOI.md')!;
  for (const t of [avec, sans]) expect(t).toContain('humalis paquet-magasin <ce dossier> --nom <nom>');
  expect(avec).toContain('publication/Boutique-2.0.0-x64.msix');
  expect(avec).not.toContain('Ajoutez d\'abord');
  expect(sans).toContain('version "1.0.0"');
});

describe('les images du Microsoft Store', () => {
  const images = (icone: string | undefined) => new Map([...produire(simple, { icone }).fichiers].filter(([n]) => n.startsWith('magasin/images/')).map(([n, c]) => [n.slice(15), Buffer.from(c.slice(BINAIRE.length), 'base64')]));
  it('sont tirées du logo, chacune à sa taille, et le manifeste ne cite qu’elles', () => {
    const lues = images(LOGO);
    expect([...lues].map(([n, o]) => [n, dimensionsImage(o)?.largeur, dimensionsImage(o)?.hauteur])).toEqual([['StoreLogo.png', 50, 50], ['Square44x44Logo.png', 44, 44], ['Square150x150Logo.png', 150, 150]]);
    const cites = [...produire(simple).manifeste.matchAll(/images\\([\w.]+)/g)].map((x) => x[1]);
    expect(new Set(cites)).toEqual(new Set(lues.keys()));
    const petite = decoderPngRgba(lues.get('Square44x44Logo.png')!)!;
    expect([...petite.rgba.subarray(0, 4)]).toEqual([200, 30, 30, 255]);
    // La grande tuile garde une marge transparente autour du logo.
    const grande = decoderPngRgba(lues.get('Square150x150Logo.png')!)!;
    expect([grande.rgba[3], grande.rgba[(75 * 150 + 75) * 4 + 3]]).toEqual([0, 255]);
  });
  it('sans logo, aucune image n’est inventée', () => {
    expect(images(undefined).size).toBe(0);
  });
});

describe('l’application empaquetée', () => {
  const { fichiers } = produire(formes);
  const lib = fichiers.get('Humalis/Formes.cs')!, appel = fichiers.get('Formes.cs')!;
  it('se reconnaît par la fonction de Windows, cherchée dans System32', () => {
    expect(fichiers.get('Humalis/Paquet.cs')).toContain('public static bool Present => ChargementNatifHumalis.Empaquetee;');
    expect(fichiers.get('Humalis/ChargementNatif.cs')).toMatch(/\[DllImport\("kernel32\.dll", CharSet = CharSet\.Unicode\), DefaultDllImportSearchPaths\(DllImportSearchPath\.System32\)\]\s+private static extern int GetCurrentPackageFullName\(/);
  });
  it('n’inscrit rien dans Windows et ne se donne pas d’identifiant', () => {
    expect(appel).toMatch(/public static void Installer\(bool retirer = false\)\s*\{\s*\/\/[^\n]*\n\s*if \(Paquet\.Present\) return;/);
    expect(lib).toMatch(/public static void Identifier\(\)\s*\{\s*\/\/[^\n]*\n\s*if \(Paquet\.Present\) return;/);
  });
  it('« en arriere plan » tourne tant qu’elle est ouverte, sans tâche planifiée', () => {
    expect(appel).toContain('if (Paquet.Present && !ponctuel) Integration.EnBoucle(() => Traiter(new[] { "--arriere-plan" }, dejaLance: true));');
    expect(lib).toContain('Interval = TimeSpan.FromMinutes(15)');
  });
  it('ses raccourcis passent par l’alias, et leurs icônes par le vrai dossier', () => {
    expect(lib).toContain('ApplicationPath = Paquet.Present ? Paquet.Alias(Schema + ".exe") : Exe');
    expect(lib).toContain('tache.IconResourcePath = Paquet.CheminReel(IconesFichier.Ico(icone));');
  });
  it('ses notifications prennent l’identifiant du paquet', () => {
    expect(fichiers.get('Humalis/Toasts.cs')).toMatch(/Paquet\.Present \? global::Windows\.UI\.Notifications\.ToastNotificationManager\.CreateToastNotifier\(\) : global::Windows\.UI\.Notifications\.ToastNotificationManager\.CreateToastNotifier\(Integration\.Aumid\)/);
  });
  it('ne cherche pas de nouvelle version sur le site : le magasin s’en charge', () => {
    const f = produire(programme('mises a jour depuis "https://telechargements.exemple.fr/boutique"', 'page "accueil" :', '>titre "Bonjour"'), { cleMisesAJour: 'pfIShU4dEXqPd5ObYNfDBiQWcXozk7estwzTnF9BamQ=' }).fichiers;
    expect(f.get('Humalis/MisesAJour.cs')).toMatch(/public static void Demarrer\(\)\s*\{\s*\/\/[^\n]*\n\s*if \(Paquet\.Present\) return;/);
    expect(f.has('Humalis/Paquet.cs')).toBe(true);
  });
  it('« quand on partage vers l’application » : la compilation dit ce qui manque dans le paquet', () => {
    const d = produire(programme('variable notes = [] avec partagee', 'quand on partage vers l\'application :', '>ajouter partage.texte a notes', 'page "accueil" :', '>titre "Bonjour"')).diagnostics;
    expect(d.map((x) => x.message).join('\n')).toContain('installée depuis le Microsoft Store, elle ne reçoit pas encore de partage');
  });
});

it('un logo .ico qui ne contient pas de PNG ne donne pas d’images, sans arrêter la compilation', () => {
  const dib = Buffer.alloc(40 + 256 * 256 * 4 + 256 * 32);
  dib.writeUInt32LE(40, 0); dib.writeInt32LE(256, 4); dib.writeInt32LE(512, 8);
  const tete = Buffer.alloc(22);
  tete.writeUInt16LE(1, 2); tete.writeUInt16LE(1, 4); tete.writeUInt32LE(dib.length, 14); tete.writeUInt32LE(22, 18);
  const { fichiers } = produire(simple, { icone: Buffer.concat([tete, dib]).toString('base64') });
  expect([...fichiers.keys()].filter((n) => n.startsWith('magasin/images/'))).toEqual([]);
});
