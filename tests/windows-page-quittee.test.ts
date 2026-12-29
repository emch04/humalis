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
    const systeme = lire('Humalis/Systeme.cs');
    expect(systeme).toMatch(/vue\.Vie = Effet\.Racine\(\(\) =>\s*\{[^}]*vue\.Entete = [^}]*vue\.Pied = [^}]*vue\.Contenu = Construire\(\);\s*\}\);/);
    expect(systeme).toMatch(/internal void Jeter\(\)\s*\{\s*Quitter\(\);\s*LacherVue\(\);/);
    expect(systeme).toMatch(/if \(garder && Page is not null && actuelle is \{ \} ici\) \{ if \(!Remplacer\(page, nom, arguments, ici\)\) Couvrir\(Page, ici\); \}\s*else Page\?\.Jeter\(\);/);
  });
  it('une action n’appartient à aucune zone de la page', () => {
    expect(/async void Lancer\(Func<Task>\? action\)[\s\S]*?\n {4}\}/.exec(lire('Humalis/Interface.cs'))![0]).toContain('Effet.APart(');
  });
});

describe('une session refusée, sur Windows', () => {
  const systeme = lire('Humalis/Systeme.cs');
  it('la page réservée laisse la place à celle de « sinon », sans attendre qu’on la rouvre', () => {
    expect(/private static async void Ouvrir\([\s\S]*?\n {4}\}/.exec(systeme)![0]).toMatch(/Page = page;\s*Garder\(page, nom, arguments\);/);
    const garder = /private static void Garder\(PageHumalis page[\s\S]*?\n {4}\}/.exec(systeme)![0];
    expect(garder).toMatch(/garde\?\.Dispose\(\);/);
    expect(garder).toMatch(/Session\.Pret && !Session\.Autorise\(qui\)/);
    // Une déconnexion suivie de « aller a "…" » : la page a déjà changé, rien à faire.
    expect(garder).toMatch(/Page != page \|\| Session\.Autorise\(qui\)\) return;/);
    // La page voulue revient après la connexion ; « revenir » ne ramène pas à la page réservée.
    expect(garder).toMatch(/voulue = \(nom, arguments\);\s*Ouvrir\(sinon, new Arguments\(\)\);/);
    expect(garder).not.toContain('historique.Add');
  });
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('le retour à la connexion, puis à la page voulue (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-session-refusee-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Reactif.cs'), lire('Humalis/Reactif.cs'));
      const routeur = /public static class Routeur\n\{[\s\S]*?\n\}\n/.exec(systeme)![0];
      writeFileSync(join(d, 'Routeur.cs'), `using System; using System.Collections.Generic; using System.Linq; using System.Threading.Tasks;
namespace Humalis;
${routeur}
public class FrameworkElement { public event Action<object, object>? Loaded; public void BringIntoView() => Loaded?.Invoke(this, this); }
public class Arguments : Dictionary<string, object?> { public object? Lire(string nom) => TryGetValue(nom, out var v) ? v : null; }
public enum DispatcherPriority { Background }
public class File { public readonly Queue<Action> Attente = new(); public void InvokeAsync(Action a, DispatcherPriority p) => Attente.Enqueue(a); public void Vider() { while (Attente.TryDequeue(out var a)) a(); } }
public class Application { public static Application? Current = new(); public File Dispatcher = new(); }
public static class UI { public static void Lancer(Func<Task>? a) => a?.Invoke(); public static Task OuvrirExterne(string a) => Task.CompletedTask; }
public static class SaisiesGardees { public static void Reposer(System.Collections.Generic.Dictionary<string, object?> ecrit) { } }
public static class Messages { public static void Afficher(string t, string g) => Console.WriteLine("§" + t); }
public static class Session
{
    public static readonly Signal Qui = new(); public static event Action? SessionFermee; public static void Fermer() => SessionFermee?.Invoke(); public static bool Pret => true; public static Task Attendre() => Task.CompletedTask;
    public static bool Autorise(string q) => Qui.Lire() is string r && (q == "connecte" || q == "role:" + r);
}
public class PageHumalis(string nom, string? reservee, string? sinon) { public string Nom => nom; public string? Reservee => reservee; public string? Sinon => sinon; public string[] ParametresDAdresse => []; public readonly Dictionary<string, FrameworkElement> Ancres = new(); public void Couvrir() { } public void Decouvrir() { } public void Jeter() { } public void LacherVue() { } public Task Charger() => Task.CompletedTask; }
`);
      writeFileSync(join(d, 'Programme.cs'), `using Humalis; using System; using System.Collections.Generic;
Routeur.Fabrique = (nom, _) => nom switch { "app" => new PageHumalis("app", "connecte", "connexion"), "gestion" => new PageHumalis("gestion", "role:gerant", "app"), _ => new PageHumalis(nom, null, null) };
var vues = new List<string>(); Routeur.Montrer += p => vues.Add(p.Nom);
void Dire(string quand) { Application.Current!.Dispatcher.Vider(); Console.WriteLine("§" + quand + " : " + string.Join(" ", vues)); vues.Clear(); }
Session.Qui.Ecrire("gerant"); Routeur.Aller("app"); Dire("ouverte");
Session.Qui.Ecrire(null); Dire("refusée");
Session.Qui.Ecrire("gerant"); Routeur.Continuer("autre"); Dire("reconnectée");
Session.Qui.Ecrire(null); Routeur.Aller("adieu"); Dire("déconnexion puis aller");
Session.Qui.Ecrire("gerant"); Routeur.Aller("gestion"); Dire("gérant");
Session.Qui.Ecrire("vendeur"); Dire("rôle retiré");
Routeur.Aller("libre"); Dire("libre"); Session.Qui.Ecrire(null); Dire("page libre");
`);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual([
        'ouverte : app', 'refusée : connexion', 'reconnectée : app', 'déconnexion puis aller : adieu', 'gérant : gestion', 'rôle retiré : app', 'libre : libre', 'page libre : ',
      ].map((l) => l.trimEnd()));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
  it('le même message déjà à l’écran ne s’empile pas, dessiné ou non', () => {
    expect(/public static void Afficher\([\s\S]*?\n {4}\}/.exec(systeme)![0]).toMatch(/if \(DejaMontre\(texte, genre, libelle\)\) return;[\s\S]*Dessinees\.Message/);
    expect(/static void Message\([\s\S]*?\n {4}\}/.exec(lire('Humalis/Dessin.cs'))![0]).toMatch(/Messages\.Oublie\([\s\S]*Messages\.Montre\(/);
  });
});

describe('le raccourci d’un composant, sur Windows', () => {
  it('est entendu tant que le composant est monté, comme sur le site', () => {
    const systeme = lire('Humalis/Systeme.cs');
    expect(/public FrameworkElement Monter\(\)[\s\S]*?\n {4}\}/.exec(systeme)![0]).toContain('Suivre();');
    expect(lire('Humalis/Dessin.cs')).toMatch(/c\.Suivre\(\);\s*Effet\.SansSuivre\(\(\) => \{ UI\.Lancer\(c\.Charger\)/);
    // La page et chacun de ses composants l'entendent ; aucun ne le cache aux autres.
    expect(systeme).toMatch(/private static bool Entendue\(string touches\)\s*\{\s*var servie = Routeur\.Page!\.Touche\(touches\);\s*foreach \(var c in ComposantHumalis\.Montes\.ToArray\(\)\) servie \|= c\.Touche\(touches\);\s*return servie;/);
    expect(/private void QuandTouche[\s\S]*?\n {4}\}/.exec(systeme)![0]).not.toContain('Routeur.Page.Touche(');
  });
});

describe('la fenêtre et ses champs, sur Windows', () => {
  it('le texte d’un champ et d’une liste suit l’échelle : chaque style qui la lit repart quand elle change', () => {
    const dessin = lire('Humalis/Dessin.cs');
    // Dans une réaction, l'échelle se lit par « ContexteSuivi » ; « Contexte » seul n'abonne personne.
    for (const [, corps] of dessin.matchAll(/new Effet\(\(\) =>\s*\{([\s\S]*?)\n {8}\}\);/g)) expect(corps).not.toMatch(/\bContexte\b/);
    expect(dessin.match(/ContexteSuivi/g)!.length).toBeGreaterThanOrEqual(5);
    expect(dessin).toMatch(/public static ContexteDessin ContexteSuivi => \(ContexteDessin\)echelle\.Lire\(\)!;/);
  });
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
