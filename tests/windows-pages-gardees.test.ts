import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// Sur Windows, « Revenir » retrouve la page telle qu'elle était : couverte, elle garde son état et suspend ses réactions ; devant, elle reprend une fois.

const { application } = compiler('page "accueil" :\n    titre "A"\n');
const fichiers = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
const lire = (nom: string) => String(fichiers.get(nom));
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

/** Le vrai code des pages et de la navigation, de la minuterie jusqu'à la fenêtre ; seule la fenêtre posée (« fenetre "…" ») en sort. */
const pages = () => {
  const s = lire('Humalis/Systeme.cs');
  const debut = s.indexOf('/// <summary>« apres 3 secondes : »'), fin = s.indexOf('/// <summary>La fenêtre de l\'application');
  expect(debut).toBeGreaterThan(0);
  expect(fin).toBeGreaterThan(debut);
  return s.slice(debut, fin).replace(/ {4}\/\/\/ <summary>Une fenêtre \(« fenetre[\s\S]*?\n {4}\}\n/, '');
};

const FAUX = `using System; using System.Collections.Generic; using System.Linq; using System.Threading.Tasks;
namespace Humalis;
public class UIElement { }
public class FrameworkElement : UIElement { public event Action<object, object>? Loaded; public void BringIntoView() => Loaded?.Invoke(this, this); }
public class Border : FrameworkElement { }
public static class Configuration { public static string Nom = "Essai"; }
public enum DispatcherPriority { Background }
public class File { public readonly Queue<Action> Attente = new(); public void InvokeAsync(Action a, DispatcherPriority p) => Attente.Enqueue(a); public void Vider() { while (Attente.TryDequeue(out var a)) a(); } }
public class Application { public static Application? Current = new(); public File Dispatcher = new(); }
/// Une horloge que l'essai fait avancer.
public class DispatcherTimer
{
    private static readonly List<DispatcherTimer> tous = new();
    private double reste; private bool marche;
    public TimeSpan Interval; public event Action<object?, object?>? Tick;
    public bool IsEnabled => marche;
    public DispatcherTimer() => tous.Add(this);
    public void Start() { marche = true; reste = Interval.TotalMilliseconds; }
    public void Stop() => marche = false;
    public static void Avancer(double ms) { for (double t = 0; t < ms; t += 100) foreach (var m in tous.ToArray()) if (m.marche && (m.reste -= 100) <= 0) { m.reste = m.Interval.TotalMilliseconds; m.Tick?.Invoke(null, null); } }
}
public static class UI { public static void Lancer(Func<Task>? a) => Effet.APart(() => a?.Invoke()); public static Task OuvrirExterne(string a) => Task.CompletedTask; }
public static class SaisiesGardees { public static void Reposer(System.Collections.Generic.Dictionary<string, object?> ecrit) { } }
public static class Messages { public static void Afficher(string t, string g) => Console.WriteLine("§" + t); }
public static class Session
{
    public static readonly Signal Qui = new("a"); public static int Fins; public static bool Pret => true; public static Task Attendre() => Task.CompletedTask;
    public static event Action? SessionFermee;
    public static void Fermer() { Fins++; SessionFermee?.Invoke(); Qui.Ecrire(null); }
    public static bool Autorise(string q) => Qui.Lire() is string;
}
public sealed class Direct(string adresse, Func<Task> relire) : IDisposable { public string Adresse => adresse; public Func<Task> Relire { get; set; } = relire; public void Dispose() { } }
public static class V { public static bool B(object? v) => v is true; public static bool EstNombre(object? v) => v is double; public static double N(object? v) => v is double d ? d : 0; }
`;

const PROGRAMME = `using Humalis; using System; using System.Collections.Generic; using System.Linq; using System.Threading.Tasks;
Routeur.Fabrique = (nom, a) => nom switch { "p" => new P(), "reservee" => new P("connecte"), _ => new Autre(nom, a) };
Routeur.Montrer += page => page.Composer(null, null);
P Ici() => (P)Routeur.Page!;
void Dire(string quand) { Application.Current!.Dispatcher.Vider(); Console.WriteLine($"§{quand} : demandes {Compte.Demandes}, composant {Compte.Composant}, tours {Compte.Tours}, une fois {Compte.Fois}, lectures {Compte.Lectures}, vues {Compte.Vues}"); Compte.Zero(); }
void Attendre(double ms) => DispatcherTimer.Avancer(ms);
Routeur.Aller("accueil");
Routeur.Aller("p"); Attendre(2500); Dire("P devant");
var premiere = Ici(); premiere.Champ.Ecrire("bonjour"); premiere.Dedans!.Choix.Ecrire("bleu"); premiere.Defilement = 340;
Compte.Partage.Ecrire(1d); Dire("P réagit");
Routeur.Aller("q"); Compte.Zero(); Attendre(5000); Compte.Partage.Ecrire(2d); Compte.Partage.Ecrire(3d); Dire("couverte par Q");
Routeur.Aller("p"); Compte.Zero(); Compte.Partage.Ecrire(4d); Dire("P encore, une seule réagit");
var seconde = Ici();
Routeur.Revenir(); Compte.Zero(); Compte.Partage.Ecrire(5d); Attendre(3000); Dire("retour à Q");
Routeur.Revenir(); Dire("retour à P");
Console.WriteLine($"§telle quelle : {ReferenceEquals(premiere, Ici())}, {Ici().Champ.Valeur}, {Ici().Dedans!.Choix.Valeur}, défilement {Ici().Defilement}");
Attendre(2000); Compte.Partage.Ecrire(6d); Dire("P reprend");
foreach (var n in new[] { "q1", "q2", "q3", "q4", "q5" }) Routeur.Aller(n);
Compte.Zero(); Compte.Partage.Ecrire(7d); Attendre(3000);
Console.WriteLine($"§loin dessous : vue {(premiere.Vue is null ? "lâchée" : "gardée")}, {Compte.Demandes} demande, {Compte.Tours} tour");
for (var i = 0; i < 5; i++) Routeur.Revenir();
Console.WriteLine($"§revenue de loin : {ReferenceEquals(premiere, Ici())}, {Ici().Champ.Valeur}, défilement {Ici().Defilement}");
Compte.Zero(); Compte.Partage.Ecrire(8d); Attendre(1000); Dire("elle réagit");
Routeur.Revenir(); Compte.Zero(); Compte.Partage.Ecrire(9d); Attendre(3000); Dire("quittée pour de bon");
// Un autre compte ne retrouve pas la page du précédent.
Routeur.Aller("reservee"); var privee = Ici(); privee.Champ.Ecrire("secret"); Routeur.Aller("libre");
Session.Fermer(); Session.Qui.Ecrire("b"); Routeur.Revenir();
Console.WriteLine($"§autre compte : {ReferenceEquals(privee, Ici())}, « {Ici().Champ.Valeur} »");
Compte.Zero(); Compte.Partage.Ecrire(10d); Dire("une seule");
// Une minuterie posée par une réponse arrivée après le départ ne tourne pas dans le dos de la page.
Ici().Tard(); Routeur.Aller("q"); Compte.Zero(); Ici2.Fin.SetResult(); Attendre(3000); Dire("réponse tardive");
// Cent onglets de la même page : une seule vit, et « revenir » retrouve les filtres d'avant, puis la page d'en dessous.
Arguments Vue(int n) => new() { ["vue"] = n.ToString() };
int Vivantes() => Autre.Toutes.Count(p => !p.Jetee);
Autre.Toutes.Clear(); Routeur.Aller("dessous"); Routeur.Aller("reglages");
for (var i = 1; i <= 100; i++) Routeur.Aller("reglages", Vue(i));
Console.WriteLine($"§cent onglets : {Vivantes()} pages vivantes, {Autre.Toutes.Count} ouvertes");
Routeur.Aller("reglages", Vue(100)); Routeur.Revenir(); Console.Write($"§revenir : vue {((Autre)Routeur.Page!).Vue}"); Routeur.Revenir(); Console.WriteLine($", puis {((Autre)Routeur.Page!).Vue}");
for (var i = 0; i < 48; i++) Routeur.Revenir();
Console.Write($"§cinquante retours : vue {((Autre)Routeur.Page!).Vue}"); Routeur.Revenir(); Console.WriteLine($", puis {Routeur.Page!.Nom}");
Routeur.Aller("produit", new() { ["id"] = "1" }); Routeur.Aller("produit", new() { ["id"] = "2" }); Routeur.Revenir();
Console.WriteLine($"§un autre produit se pose dessus : {((Autre)Routeur.Page!).Id}");

static class Ici2 { public static TaskCompletionSource Fin = new(); }
static class Compte { public static readonly Signal Partage = new(0d); public static int Demandes, Composant, Tours, Fois, Lectures, Vues; public static void Zero() => (Demandes, Composant, Tours, Fois, Lectures, Vues) = (0, 0, 0, 0, 0, 0); }
sealed class Autre : PageHumalis
{
    public static readonly List<Autre> Toutes = new();
    private readonly string nom; public readonly object? Vue, Id; public bool Jetee;
    public Autre(string nom, Arguments a) { (this.nom, Vue, Id) = (nom, a.Lire("vue"), a.Lire("id")); Toutes.Add(this); }
    public override string Nom => nom; public override string[] ParametresDAdresse => nom == "produit" ? new[] { "id" } : Array.Empty<string>();
    public override FrameworkElement Construire() { Effet.Attacher(new Fin(() => Jetee = true)); return new Border(); }
}
sealed class Fin(Action faire) : IDisposable { public void Dispose() => faire(); }
sealed class P(string? reservee = null) : PageHumalis
{
    public readonly Signal Champ = new(""); public Dedans? Dedans;
    public override string Nom => "p"; public override string? Reservee => reservee; public override string? Sinon => "accueil";
    public override FrameworkElement Construire()
    {
        Compte.Vues++;
        new Effet(() => { _ = Compte.Partage.Lire(); Compte.Demandes++; });
        new Effet(() => { Dedans = new Dedans(); Dedans.Monter(); });
        return new Border();
    }
    public override Task Charger()
    {
        Compte.Lectures++;
        relances.TryAdd("notes", () => { Compte.Lectures++; return Task.CompletedTask; });
        Arreter(Minuterie.Toutes(1000, () => { Compte.Tours++; return Task.CompletedTask; }));
        Arreter(Minuterie.Apres(1500, () => { Compte.Fois++; return Task.CompletedTask; }));
        return Task.CompletedTask;
    }
    public async void Tard() { await Ici2.Fin.Task; Arreter(Minuterie.Toutes(1000, () => { Compte.Tours += 100; return Task.CompletedTask; })); }
}
sealed class Dedans : ComposantHumalis
{
    public readonly Signal Choix = new("rouge");
    public override FrameworkElement Construire() { new Effet(() => { _ = Compte.Partage.Lire(); Compte.Composant++; }); return new Border(); }
}
`;

describe('les pages de l’historique, sur Windows', () => {
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('« Revenir » retrouve la page, son état et sa place ; elle reprend une fois (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-pages-gardees-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Reactif.cs'), lire('Humalis/Reactif.cs'));
      writeFileSync(join(d, 'Pages.cs'), `using System; using System.Collections.Generic; using System.Linq; using System.Threading.Tasks;\nnamespace Humalis;\n${pages()}`);
      writeFileSync(join(d, 'Faux.cs'), FAUX);
      writeFileSync(join(d, 'Programme.cs'), PROGRAMME);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, (r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 10).join('\n')).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual([
        'P devant : demandes 1, composant 1, tours 2, une fois 1, lectures 1, vues 1',
        'P réagit : demandes 1, composant 1, tours 0, une fois 0, lectures 0, vues 0',
        'couverte par Q : demandes 0, composant 0, tours 0, une fois 0, lectures 0, vues 0',
        'P encore, une seule réagit : demandes 1, composant 1, tours 0, une fois 0, lectures 0, vues 0',
        'retour à Q : demandes 0, composant 0, tours 0, une fois 0, lectures 0, vues 0',
        'retour à P : demandes 1, composant 1, tours 0, une fois 0, lectures 1, vues 0',
        'telle quelle : True, bonjour, bleu, défilement 340',
        'P reprend : demandes 1, composant 1, tours 2, une fois 0, lectures 0, vues 0',
        'loin dessous : vue lâchée, 0 demande, 0 tour',
        'revenue de loin : True, bonjour, défilement 340',
        'elle réagit : demandes 1, composant 1, tours 1, une fois 0, lectures 0, vues 0',
        'quittée pour de bon : demandes 0, composant 0, tours 0, une fois 0, lectures 0, vues 0',
        'autre compte : False, «  »',
        'une seule : demandes 1, composant 1, tours 0, une fois 0, lectures 0, vues 0',
        'réponse tardive : demandes 0, composant 0, tours 0, une fois 0, lectures 0, vues 0',
        'cent onglets : 2 pages vivantes, 102 ouvertes',
        'revenir : vue 99, puis 98',
        'cinquante retours : vue 50, puis dessous',
        'un autre produit se pose dessus : 1',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  it('la fenêtre rend la vue gardée et sa place ; une scène ou un média se refait', () => {
    const s = lire('Humalis/Systeme.cs'), afficher = /private void Afficher\(PageHumalis page\)[\s\S]*?\n {4}\}/.exec(s)![0];
    expect(afficher).toMatch(/avant\.Defilement = defilement\.VerticalOffset;/);
    expect(afficher).toMatch(/if \(ARefaire\(avant\.Vue\?\.Contenu\)\) avant\.LacherVue\(\);/);
    expect(afficher).toMatch(/page\.Composer\(construireEntete, construireP\)/);
    expect(afficher).toMatch(/defilement\.ScrollToVerticalOffset\(page\.Defilement\);/);
  });
});
