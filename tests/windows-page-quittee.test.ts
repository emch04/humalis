import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// Sur Windows, une page quittée s'arrête en entier : ce qu'elle lisait ne la relance plus, et aucune demande ne part en double.

const projet = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
};
const fichiers = projet(['page "accueil" dessinee pour 1280 par 820 :', '    titre "A"', '    case a cocher "Rester connecté"'].join('\n'));
const lire = (nom: string) => String(fichiers.get(nom));
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

describe('une page quittée, sur Windows', () => {
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('ses réactions s’arrêtent avec elle, celles de ses composants aussi (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-page-quittee-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Reactif.cs'), lire('Humalis/Reactif.cs'));
      writeFileSync(join(d, 'Programme.cs'), `using Humalis; using System;
var partage = new Signal(0.0); var autre = new Signal(0.0);
var demandes = 0; var composant = 0; var pages = 0; var attaches = 0;
Effet Page() => Effet.Racine(() =>
{
    pages++;
    _ = autre.Lire();
    new Effet(() => { _ = partage.Lire(); demandes++; });
    // Un composant : construit sans suivre ce qu'il lit, mais à la page quand même.
    new Effet(() => Effet.SansSuivre(() => { _ = autre.Lire(); new Effet(() => { _ = partage.Lire(); composant++; }); Effet.Attacher(new Fin(() => attaches++)); return 0; }));
});
var premiere = Page();
partage.Ecrire(1.0);
Console.WriteLine($"§ouverte : {demandes} {composant}");
autre.Ecrire(1.0);
Console.WriteLine($"§lue sans suivre : pages {pages}, composant {composant}");
premiere.Dispose();
partage.Ecrire(2.0);
Console.WriteLine($"§quittée : {demandes} {composant}, arrêts {attaches}");
Page();
partage.Ecrire(3.0);
Console.WriteLine($"§rouverte : {demandes} {composant}");
// Une page qui en ouvre une autre pendant une réaction : la nouvelle n'est pas à l'ancienne.
Effet? seconde = null; var vues = 0; var aller = new Signal(false);
var ancienne = Effet.Racine(() => new Effet(() => { if (aller.Lire() is true) seconde ??= Effet.Racine(() => new Effet(() => { _ = partage.Lire(); vues++; })); }));
aller.Ecrire(true);
ancienne.Dispose();
partage.Ecrire(4.0);
Console.WriteLine($"§nouvelle page : {vues}");
// Une page arrêtée pendant qu'elle se dessine ne laisse rien derrière elle.
Effet? coupee = null; var reste = 0; var couper = new Signal(false);
coupee = Effet.Racine(() => new Effet(() => { if (couper.Lire() is not true) return; coupee!.Dispose(); new Effet(() => { _ = partage.Lire(); reste++; }); }));
couper.Ecrire(true);
var avant = reste;
partage.Ecrire(5.0);
Console.WriteLine($"§coupée : {reste - avant}");
// Une action lancée par une réaction n'est à personne, et ne l'abonne pas.
var tours = 0; var lances = 0; var depart = new Signal(false);
new Effet(() => { tours++; if (depart.Lire() is true) Effet.APart(() => { _ = partage.Lire(); new Effet(() => { _ = partage.Lire(); lances++; }); }); });
depart.Ecrire(true);
partage.Ecrire(6.0);
Console.WriteLine($"§action : tours {tours}, lancée {lances}");
sealed class Fin(Action a) : IDisposable { public void Dispose() => a(); }
`);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual([
        'ouverte : 2 2', 'lue sans suivre : pages 1, composant 2', 'quittée : 2 2, arrêts 1', 'rouverte : 4 4', 'nouvelle page : 2', 'coupée : 0', 'action : tours 2, lancée 2',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  it('la fenêtre arrête la page d’avant, son en-tête et son pied, avant de montrer la suivante', () => {
    const afficher = /private void Afficher\(PageHumalis page\)[\s\S]*?\n {4}\}/.exec(lire('Humalis/Systeme.cs'))![0];
    expect(afficher).toMatch(/vie\?\.Dispose\(\);\s*vie = Effet\.Racine\(\(\) =>\s*\{[^}]*entete\.Content = [^}]*pied\.Content = [^}]*contenu\.Content = page\.Construire\(\);\s*\}\);/);
  });
  it('une action n’appartient à aucune zone de la page', () => {
    expect(/async void Lancer\(Func<Task>\? action\)[\s\S]*?\n {4}\}/.exec(lire('Humalis/Interface.cs'))![0]).toContain('Effet.APart(');
  });
});

describe('la fenêtre et ses champs, sur Windows', () => {
  it('s’ouvre au milieu de la place libre, jamais sous la barre des tâches', () => {
    const systeme = lire('Humalis/Systeme.cs');
    expect(systeme).toMatch(/Loaded \+= \(_, _\) => Dispatcher\.InvokeAsync\(Rentrer/);
    expect(/private void Rentrer\(\)[\s\S]*?\n {4}\}/.exec(systeme)![0]).toMatch(/SystemParameters\.WorkArea[\s\S]*Left = [\s\S]*Top = /);
  });
  it('cliquer le texte d’une case la coche, comme le <label> du site', () => {
    expect(lire('Pages/PageAccueil.cs')).toMatch(/Dessin\.Etiquette\(\s*\(\) => [\s\S]*?Dessin\.Case\(/);
    expect(lire('Humalis/Dessin.cs')).toMatch(/BoiteDessinee Etiquette\([\s\S]*?saisie\.IsChecked = saisie\.IsChecked != true/);
  });
  it('un trait plus fin qu’un pixel de l’écran garde un pixel, à sa place', () => {
    expect(lire('Humalis/Dessin.cs')).toMatch(/Arrange\(new Rect\(c\.X, c\.Y, Visible\(c\.L, ppp\), Visible\(c\.H, ppp\)\)\)/);
  });
  it('revient devant le navigateur après l’accord de Google', () => {
    expect(lire('Humalis/Systeme.cs')).toMatch(/public void PasserDevant\(\)[\s\S]*?Topmost = true;\s*Activate\(\);\s*Topmost = toujours;/);
  });
});
